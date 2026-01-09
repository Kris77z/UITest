# Demo App Upgrade: Complex Components & Interactions

## Overview
We have upgraded the `demo-app` to include a new "Project Management" module. This upgrade introduces more complex UI components, state management, and user interactions, making it a better candidate for testing the "Active Exploration" (Dynamic Context Discovery) capabilities of the AI Agent.

## Key Changes

### 1. New Page: Project Management (`/projects`)
- **Location**: `src/app/projects/page.tsx`
- **Features**:
  - **Dynamic List**: Displays a grid of project cards with status and priority indicators.
  - **State Management**: Uses `useState` to manage the list of projects, modal visibility, and form data.
  - **Interactions**:
    - **Create Project**: A modal with a form to add new projects. Includes validation for required fields.
    - **Delete Project**: Ability to remove a project from the list.
    - **Navigation**: "Back to Dashboard" button.
- **UI Elements**:
  - `data-testid` attributes added to all key interaction points (buttons, inputs, cards) to facilitate AI discovery.
  - Modal dialog with backdrop blur.
  - Form inputs: Text info, Textarea descriptions, Dropdown selects for Priority/Status.

### 2. Dashboard Update (`/dashboard`)
- **Location**: `src/app/dashboard/page.tsx`
- **Changes**:
  - Added a navigation bar in the header.
  - Added a "Projects" link (`data-testid="nav-projects"`) to navigate to the new module.

## Objectives for AI Testing
The goal of these changes is to verify if the AI Agent can:
1.  **Discover** the new `/projects` route via the navigation link or codebase scanning.
2.  **Understand** the semantics of the "Project Management" interface (Create, List, Delete).
3.  **Interact** with the modal form (Fill inputs, Select dropdowns, Submit).
4.  **Verify** the state change (e.g., a new project appears in the list after creation).
