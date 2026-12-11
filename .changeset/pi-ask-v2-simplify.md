---
"@geoqiao/pi-ask": major
---

- Edit settings in your existing JSON file. Pi Ask removes the `/ask-settings` dialog and the five-version migration engine. The read-only loader accepts supported fields in older files and fills in missing or invalid fields with defaults.
- Use the built-in keyboard shortcuts. Custom `keymaps` entries and their shortcut syntax are no longer supported.
- The local `remote-ask` event bridge has been removed. The portable RPC flow remains available.
- Pi Ask simplifies form state and rendering and adds property-based tests for state transitions. The core `ask_user` and `/answer` flows retain single and multiple selection, previews, custom answers, notes, review, clarification, and session recovery.
