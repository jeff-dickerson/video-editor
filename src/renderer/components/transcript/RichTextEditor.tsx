import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { createEditor, Descendant, Node as SlateNode, Editor, Range, Path, Transforms } from 'slate';
import { Slate, Editable, withReact, ReactEditor } from 'slate-react';
import { withHistory } from 'slate-history';
import './RichTextEditor.css';

interface RichTextEditorProps {
  initialValue?: string | Descendant[];
  onChange?: (value: string) => void;
  readOnly?: boolean;
  className?: string;
  placeholder?: string;
  onTimestampClick?: (timestamp: number) => void;
  currentVideoTime?: number;
  highlightCurrentWord?: boolean;
}

// Define custom element types
type CustomElement = {
  type: 'paragraph';
  children: CustomText[];
}

type CustomText = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  timestamp?: number;
  current?: boolean;
}

declare module 'slate' {
  interface CustomTypes {
    Editor: ReactEditor;
    Element: CustomElement;
    Text: CustomText;
  }
}

// Helper to convert plain text to Slate's internal format
const textToSlate = (text: string): Descendant[] => {
  if (!text) {
    return [{ type: 'paragraph', children: [{ text: '' }] }];
  }

  // Split text by lines and convert to Slate structure
  return text.split('\n').map(line => ({
    type: 'paragraph',
    children: [{ text: line }]
  }));
};

// Helper to convert Slate's internal format to plain text
const slateToText = (nodes: Descendant[]): string => {
  return nodes.map(n => SlateNode.string(n)).join('\n');
};

// Helper to find a text node with timestamp close to the provided time
const findNodeAtTimestamp = (
  editor: Editor,
  nodes: Descendant[],
  time: number,
  thresholdSeconds: number = 0.5
): { path: Path; node: CustomText } | null => {
  // Function to recursively search for nodes with timestamp
  const search = (node: any, path: Path): { path: Path; node: CustomText } | null => {
    // If we've reached a text node with a timestamp
    if ('text' in node && 'timestamp' in node && typeof node.timestamp === 'number') {
      if (Math.abs(node.timestamp - time) <= thresholdSeconds) {
        return { path, node: node as CustomText };
      }
    }

    // If we have children, recursively search them
    if (Array.isArray(node.children)) {
      for (let i = 0; i < node.children.length; i++) {
        const result = search(node.children[i], [...path, i]);
        if (result) return result;
      }
    }

    // No matching node found in this branch
    return null;
  };

  // Start the search from the root
  for (let i = 0; i < nodes.length; i++) {
    const result = search(nodes[i], [i]);
    if (result) return result;
  }

  return null;
};

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  initialValue = '',
  onChange,
  readOnly = false,
  className = '',
  placeholder = 'Enter text here...',
  onTimestampClick,
  currentVideoTime = 0,
  highlightCurrentWord = true
}) => {
  // Initialize editor
  const editor = useMemo(() => withHistory(withReact(createEditor())), []);
  const editorRef = useRef<HTMLDivElement>(null);
  
  // Set initial value
  const [value, setValue] = useState<Descendant[]>(() => {
    if (typeof initialValue === 'string') {
      return textToSlate(initialValue);
    } else if (Array.isArray(initialValue)) {
      return initialValue;
    }
    return [{ type: 'paragraph', children: [{ text: '' }] }];
  });

  // Track current word highlight state
  const [currentWordNode, setCurrentWordNode] = useState<{
    path: Path;
    node: CustomText;
  } | null>(null);

  // Handle value change
  const handleChange = useCallback((newValue: Descendant[]) => {
    setValue(newValue);
    
    if (onChange) {
      const textValue = slateToText(newValue);
      onChange(textValue);
    }
  }, [onChange]);
  
  // Handle click on timestamp text
  const handleClick = useCallback((event: React.MouseEvent) => {
    if (!onTimestampClick) return;
    
    // Check if the click was on a timestamp-text element
    const target = event.target as HTMLElement;
    const timestampElement = target.closest('.timestamp-text');
    
    if (timestampElement) {
      const timestamp = timestampElement.getAttribute('data-timestamp');
      if (timestamp) {
        onTimestampClick(parseFloat(timestamp));
      }
    }
  }, [onTimestampClick]);

  // Update current word highlight based on video time
  useEffect(() => {
    if (!highlightCurrentWord || !currentVideoTime || readOnly) return;

    // Reset previous highlight
    if (currentWordNode) {
      try {
        const { path, node } = currentWordNode;
        Editor.removeMark(editor, 'current');
      } catch (err) {
        // Node may no longer exist
      }
    }

    // Find and highlight the new current word
    const matchingNode = findNodeAtTimestamp(editor, value, currentVideoTime);
    if (matchingNode) {
      try {
        const { path, node } = matchingNode;
        Transforms.select(editor, path);
        Editor.addMark(editor, 'current', true);
        setCurrentWordNode(matchingNode);

        // Scroll to the current word if it's out of view
        if (editorRef.current) {
          const element = document.querySelector('.current-word');
          if (element) {
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      } catch (err) {
        console.error('Error highlighting current word:', err);
      }
    } else {
      setCurrentWordNode(null);
    }
  }, [currentVideoTime, value, editor, highlightCurrentWord, readOnly]);

  // Render the editor
  return (
    <div className={`rich-text-editor ${className}`} onClick={handleClick} ref={editorRef}>
      <Slate
        editor={editor}
        initialValue={value}
        onChange={handleChange}
      >
        <Editable
          readOnly={readOnly}
          placeholder={placeholder}
          className="rich-text-editable"
          renderElement={props => {
            const { attributes, children, element } = props;
            switch (element.type) {
              case 'paragraph':
                return <p {...attributes}>{children}</p>;
              default:
                return <p {...attributes}>{children}</p>;
            }
          }}
          renderLeaf={props => {
            const { attributes, children, leaf } = props;
            let leafElement = <span {...attributes}>{children}</span>;
            
            if (leaf.bold) {
              leafElement = <strong>{leafElement}</strong>;
            }
            
            if (leaf.italic) {
              leafElement = <em>{leafElement}</em>;
            }
            
            if (leaf.underline) {
              leafElement = <u>{leafElement}</u>;
            }
            
            if (leaf.timestamp !== undefined) {
              leafElement = (
                <span 
                  className="timestamp-text" 
                  data-timestamp={leaf.timestamp}
                  title={`Jump to ${formatTimestamp(leaf.timestamp)}`}
                >
                  {leafElement}
                </span>
              );
            }
            
            if (leaf.current) {
              leafElement = <span className="current-word">{leafElement}</span>;
            }
            
            return leafElement;
          }}
        />
      </Slate>
    </div>
  );
};

// Helper to format timestamp as MM:SS
const formatTimestamp = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export default RichTextEditor; 