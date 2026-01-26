"""
Enhanced Snapshot with Element Refs for Deterministic Element Selection

This module generates accessibility snapshots with embedded refs that can be
used to click/fill/interact with elements without re-querying the DOM.

Inspired by: agent-browser/src/snapshot.ts

Example output:
  - heading "Example Domain" [ref=e1] [level=1]
  - paragraph: Some text content
  - button "Submit" [ref=e2]
  - textbox "Email" [ref=e3]

Usage:
  snapshot = await get_enhanced_snapshot(page)
  # LLM sees: button "Login" [ref=e3]
  # LLM commands: click @e3
  # System uses: refs["e3"]["selector"] -> getByRole('button', { name: 'Login' })
"""

import re
from typing import Dict, List, Optional, Any, Set
from dataclasses import dataclass, field


# =============================================================================
# Types
# =============================================================================

@dataclass
class RefInfo:
    """Information about a ref-mapped element."""
    selector: str           # Playwright selector: getByRole('button', { name: 'Login' })
    role: str               # ARIA role: button, textbox, link, etc.
    name: Optional[str]     # Accessible name (if any)
    nth: Optional[int] = None  # Index for disambiguation when multiple matches


@dataclass  
class EnhancedSnapshot:
    """Result of getEnhancedSnapshot."""
    tree: str               # The enhanced ARIA tree text (for LLM prompt)
    refs: Dict[str, RefInfo]  # Ref ID -> element info


@dataclass
class SnapshotOptions:
    """Options for snapshot generation."""
    interactive: bool = False  # Only include interactive elements
    max_depth: Optional[int] = None  # Maximum depth of tree to include
    compact: bool = False  # Remove structural elements without content
    selector: Optional[str] = None  # CSS selector to scope the snapshot


# =============================================================================
# Role Classifications
# =============================================================================

# Roles that are interactive and should get refs
INTERACTIVE_ROLES: Set[str] = {
    'button',
    'link', 
    'textbox',
    'checkbox',
    'radio',
    'combobox',
    'listbox',
    'menuitem',
    'menuitemcheckbox',
    'menuitemradio',
    'option',
    'searchbox',
    'slider',
    'spinbutton',
    'switch',
    'tab',
    'treeitem',
}

# Roles that provide content context (get refs for text extraction)
CONTENT_ROLES: Set[str] = {
    'heading',
    'cell',
    'gridcell',
    'columnheader',
    'rowheader',
    'listitem',
    'article',
    'region',
    'main',
    'navigation',
}

# Roles that are purely structural (can be filtered in compact mode)
STRUCTURAL_ROLES: Set[str] = {
    'generic',
    'group',
    'list',
    'table',
    'row',
    'rowgroup',
    'grid',
    'treegrid',
    'menu',
    'menubar',
    'toolbar',
    'tablist',
    'tree',
    'directory',
    'document',
    'application',
    'presentation',
    'none',
}


# =============================================================================
# Ref Counter
# =============================================================================

class RefCounter:
    """Thread-safe ref counter for generating element refs."""
    
    def __init__(self):
        self._counter = 0
    
    def reset(self):
        """Reset counter (call at start of each snapshot)."""
        self._counter = 0
    
    def next(self) -> str:
        """Generate next ref ID."""
        self._counter += 1
        return f"e{self._counter}"


# Global ref counter instance
_ref_counter = RefCounter()


# =============================================================================
# Role-Name Tracker (for duplicate detection)
# =============================================================================

class RoleNameTracker:
    """Track role+name combinations to detect duplicates."""
    
    def __init__(self):
        self._counts: Dict[str, int] = {}
        self._refs_by_key: Dict[str, List[str]] = {}
    
    def _get_key(self, role: str, name: Optional[str]) -> str:
        return f"{role}:{name or ''}"
    
    def get_next_index(self, role: str, name: Optional[str]) -> int:
        """Get next index for this role+name combination."""
        key = self._get_key(role, name)
        current = self._counts.get(key, 0)
        self._counts[key] = current + 1
        return current
    
    def track_ref(self, role: str, name: Optional[str], ref: str):
        """Track that a ref uses this role+name."""
        key = self._get_key(role, name)
        if key not in self._refs_by_key:
            self._refs_by_key[key] = []
        self._refs_by_key[key].append(ref)
    
    def get_duplicate_keys(self) -> Set[str]:
        """Get all role+name keys that have duplicates."""
        return {key for key, refs in self._refs_by_key.items() if len(refs) > 1}


# =============================================================================
# Helper Functions
# =============================================================================

def build_selector(role: str, name: Optional[str]) -> str:
    """Build a Playwright selector string for storing in ref map."""
    if name:
        escaped_name = name.replace('"', '\\"')
        return f"getByRole('{role}', {{ name: \"{escaped_name}\", exact: true }})"
    return f"getByRole('{role}')"


def get_indent_level(line: str) -> int:
    """Get indentation level (number of spaces / 2)."""
    match = re.match(r'^(\s*)', line)
    if match:
        return len(match.group(1)) // 2
    return 0


# =============================================================================
# Core Snapshot Processing
# =============================================================================

def process_line(
    line: str,
    refs: Dict[str, RefInfo],
    options: SnapshotOptions,
    tracker: RoleNameTracker
) -> Optional[str]:
    """Process a single line: add ref if needed, filter if requested."""
    depth = get_indent_level(line)
    
    # Check max depth
    if options.max_depth is not None and depth > options.max_depth:
        return None
    
    # Match lines like:
    #   - button "Submit"
    #   - heading "Title" [level=1]
    #   - link "Click me":
    match = re.match(r'^(\s*-\s*)(\w+)(?:\s+"([^"]*)")?(.*)$', line)
    
    if not match:
        # Metadata lines (like /url:) or text content
        if options.interactive:
            return None
        return line
    
    prefix, role, name, suffix = match.groups()
    role_lower = role.lower()
    
    # Skip metadata lines (like /url:)
    if role.startswith('/'):
        return line
    
    is_interactive = role_lower in INTERACTIVE_ROLES
    is_content = role_lower in CONTENT_ROLES
    is_structural = role_lower in STRUCTURAL_ROLES
    
    # In interactive-only mode, filter non-interactive elements
    if options.interactive and not is_interactive:
        return None
    
    # In compact mode, skip unnamed structural elements
    if options.compact and is_structural and not name:
        return None
    
    # Add ref for interactive or named content elements
    should_have_ref = is_interactive or (is_content and name)
    
    if should_have_ref:
        ref = _ref_counter.next()
        nth = tracker.get_next_index(role_lower, name)
        tracker.track_ref(role_lower, name, ref)
        
        refs[ref] = RefInfo(
            selector=build_selector(role_lower, name),
            role=role_lower,
            name=name,
            nth=nth
        )
        
        # Build enhanced line with ref
        enhanced = f"{prefix}{role}"
        if name:
            enhanced += f' "{name}"'
        enhanced += f" [ref={ref}]"
        # Only show nth in output if it's > 0
        if nth > 0:
            enhanced += f" [nth={nth}]"
        if suffix:
            enhanced += suffix
        
        return enhanced
    
    return line


def process_aria_tree(
    aria_tree: str,
    refs: Dict[str, RefInfo],
    options: SnapshotOptions
) -> str:
    """Process ARIA snapshot: add refs and apply filters."""
    lines = aria_tree.split('\n')
    result: List[str] = []
    tracker = RoleNameTracker()
    
    # For interactive-only mode, collect just interactive elements
    if options.interactive:
        for line in lines:
            match = re.match(r'^(\s*-\s*)(\w+)(?:\s+"([^"]*)")?(.*)$', line)
            if not match:
                continue
            
            prefix, role, name, suffix = match.groups()
            role_lower = role.lower()
            
            if role_lower in INTERACTIVE_ROLES:
                ref = _ref_counter.next()
                nth = tracker.get_next_index(role_lower, name)
                tracker.track_ref(role_lower, name, ref)
                
                refs[ref] = RefInfo(
                    selector=build_selector(role_lower, name),
                    role=role_lower,
                    name=name,
                    nth=nth
                )
                
                enhanced = f"- {role}"
                if name:
                    enhanced += f' "{name}"'
                enhanced += f" [ref={ref}]"
                if nth > 0:
                    enhanced += f" [nth={nth}]"
                if suffix and '[' in suffix:
                    enhanced += suffix
                
                result.append(enhanced)
        
        # Post-process: remove nth from non-duplicates
        _remove_nth_from_non_duplicates(refs, tracker)
        return '\n'.join(result) if result else '(no interactive elements)'
    
    # Normal processing with depth/compact filters
    for line in lines:
        processed = process_line(line, refs, options, tracker)
        if processed is not None:
            result.append(processed)
    
    # Post-process: remove nth from non-duplicates
    _remove_nth_from_non_duplicates(refs, tracker)
    
    # If compact mode, remove empty structural elements
    if options.compact:
        return _compact_tree('\n'.join(result))
    
    return '\n'.join(result)


def _remove_nth_from_non_duplicates(refs: Dict[str, RefInfo], tracker: RoleNameTracker):
    """Remove nth from refs that don't have duplicates (keeps locators simple)."""
    duplicate_keys = tracker.get_duplicate_keys()
    
    for ref, data in refs.items():
        key = f"{data.role}:{data.name or ''}"
        if key not in duplicate_keys:
            data.nth = None


def _compact_tree(tree: str) -> str:
    """Remove empty structural branches in compact mode."""
    lines = tree.split('\n')
    result: List[str] = []
    
    for i, line in enumerate(lines):
        # Always keep lines with refs
        if '[ref=' in line:
            result.append(line)
            continue
        
        # Keep lines with text content (after :)
        if ':' in line and not line.endswith(':'):
            result.append(line)
            continue
        
        # Check if this structural element has children with refs
        current_indent = get_indent_level(line)
        has_relevant_children = False
        
        for j in range(i + 1, len(lines)):
            child_indent = get_indent_level(lines[j])
            if child_indent <= current_indent:
                break
            if '[ref=' in lines[j]:
                has_relevant_children = True
                break
        
        if has_relevant_children:
            result.append(line)
    
    return '\n'.join(result)


# =============================================================================
# Main API
# =============================================================================

async def get_enhanced_snapshot(
    page,  # Playwright Page object
    options: SnapshotOptions = None
) -> EnhancedSnapshot:
    """
    Get enhanced accessibility snapshot with refs.
    
    Args:
        page: Playwright Page object
        options: Snapshot options
    
    Returns:
        EnhancedSnapshot with tree and refs
    """
    if options is None:
        options = SnapshotOptions()
    
    _ref_counter.reset()
    refs: Dict[str, RefInfo] = {}
    
    # Get ARIA snapshot from Playwright
    try:
        if options.selector:
            locator = page.locator(options.selector)
        else:
            locator = page.locator(':root')
        
        aria_tree = await locator.aria_snapshot()
    except Exception as e:
        return EnhancedSnapshot(
            tree=f"(error: {str(e)})",
            refs={}
        )
    
    if not aria_tree:
        return EnhancedSnapshot(
            tree="(empty)",
            refs={}
        )
    
    # Parse and enhance the ARIA tree
    enhanced_tree = process_aria_tree(aria_tree, refs, options)
    
    return EnhancedSnapshot(tree=enhanced_tree, refs=refs)


def parse_ref(arg: str) -> Optional[str]:
    """
    Parse a ref from command argument.
    
    Examples:
        "@e1" -> "e1"
        "ref=e1" -> "e1" 
        "e1" -> "e1"
    """
    if arg.startswith('@'):
        return arg[1:]
    if arg.startswith('ref='):
        return arg[4:]
    if re.match(r'^e\d+$', arg):
        return arg
    return None


def get_snapshot_stats(tree: str, refs: Dict[str, RefInfo]) -> Dict[str, int]:
    """Get snapshot statistics."""
    interactive_count = sum(1 for r in refs.values() if r.role in INTERACTIVE_ROLES)
    
    return {
        "lines": len(tree.split('\n')),
        "chars": len(tree),
        "tokens": len(tree) // 4,  # Rough estimate
        "refs": len(refs),
        "interactive": interactive_count
    }


def refs_to_dict(refs: Dict[str, RefInfo]) -> Dict[str, Dict[str, Any]]:
    """Convert RefInfo objects to plain dicts for JSON serialization."""
    return {
        ref: {
            "selector": info.selector,
            "role": info.role,
            "name": info.name,
            "nth": info.nth
        }
        for ref, info in refs.items()
    }
