# Project presets

Store each repository-provided project in one JSON file in this directory. The filename (without `.json`) is its stable project key; use lowercase words separated by hyphens. JSON contains the editable preset definition, without a preset ID, credentials, broker settings, or runtime data.

`iqe-reviewer-6a.json` provides **IQE Reviewer 6a** with the existing 33 optional tools and open object Output schema. Blank provider/model inherit the DSH default. The preset must submit business reports through `report_result`.

On first load, the plugin generates a random preset ID and persists the project-to-preset binding in authenticated profile settings. An existing unbound preset with the same display name is adopted without changing its contents. Later starts and Git pulls preserve the saved name, prompt, tools, model and Output schema. The JSON definition supplies initial values, rather than overriding user edits on every start.

Project presets are editable but cannot be deleted or have their IDs replaced through either configuration interface, the settings API, or guided setup. Ordinary user-created presets retain their existing removal behavior. This directory is included in the installable plugin, so fresh clones and plugin installations both receive the project preset without copying local profiles. No MQ role or broker connection is enabled automatically.
