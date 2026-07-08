# Testing Documentation

This directory contains tests for the Vid Studio application. The tests are organized into different categories to make them easier to maintain and extend.

## Directory Structure

- `src/__tests__/` - Root test directory
  - `components/` - Component tests
    - `transcript/` - Tests for transcript-related components
  - `utils/` - Utility function tests
  - `__mocks__/` - Mock files for CSS, images, etc.

## Running Tests

To run all tests:

```bash
npm test
```

To run tests with coverage:

```bash
npm test -- --coverage
```

To run a specific test file:

```bash
npm test -- path/to/test-file.test.ts
```

## Writing Tests

### Component Tests

For component tests, we use React Testing Library. Here's a basic example:

```tsx
import { render, screen, fireEvent } from '@testing-library/react';
import YourComponent from '../path/to/component';

describe('YourComponent', () => {
  it('renders correctly', () => {
    render(<YourComponent />);
    expect(screen.getByText('Expected Text')).toBeInTheDocument();
  });
  
  it('responds to user interaction', () => {
    const handleClick = jest.fn();
    render(<YourComponent onClick={handleClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(handleClick).toHaveBeenCalled();
  });
});
```

### Utility Tests

For utility functions, focus on testing various input scenarios:

```ts
import { yourUtilityFunction } from '../path/to/utils';

describe('yourUtilityFunction', () => {
  it('handles normal inputs correctly', () => {
    expect(yourUtilityFunction('normal input')).toBe('expected output');
  });
  
  it('handles edge cases', () => {
    expect(yourUtilityFunction(null)).toBeNull();
    expect(yourUtilityFunction('')).toBe('');
  });
});
```

## Mocking

For components that use Electron APIs or other external dependencies, use Jest's mocking capabilities:

```ts
// Mock the window.api object
jest.mock('../../path/to/module', () => ({
  functionToMock: jest.fn().mockReturnValue('mocked result')
}));
```

## Test Coverage

Aim for high test coverage, especially for utility functions and core components. Focus on testing:

1. Component rendering with different props
2. User interactions
3. Edge cases in utility functions
4. Integration between components

## Best Practices

1. Keep tests focused and simple
2. Use descriptive test names
3. Group related tests together
4. Test behavior, not implementation details
5. Write isolated tests that don't depend on other tests 