# Changelog

[Deutsch](CHANGELOG.de.md)

## [0.3.0] - 2026-12-26

### Added

- Estimated days until watering on tile and card. The estimate learns from the fall of the soil moisture and follows the weather of the last days.
- Search past watering: in the statistics under "Watering" a button finds past watering in the stored readings. Only what you confirm is added.
- Choose picture: zoom the crop with two fingers and move it at the same time, on a computer with the mouse wheel or the slider.
- Default card design: set it once under "Settings" > "Cards". Cards without a design of their own take over every change, and a button applies the default to the others too.

### Changed

- The "Times" tab shows the day from 0 to 24 with bells, times and quiet hours. Whoever follows the default is just a short line.
- The "Default" tab is now called "Messages".
- With the update the most common design of your cards becomes the default, the others keep theirs. Everything looks as before.
- A version before 0.3.0 can no longer read the saved settings. Going back needs a Home Assistant backup.

### Fixed

- Adding an older watering no longer resets "Last watered" and the schedule.
- The log sorts entries added later by their own time.
- Translating the care tips after a start runs in the right thread.

## [0.2.1] - 2026-12-26

### Changed

- The window for the times is as large as the settings window behind it.
- The statistics charts also draw themselves when the device reduces motion.

### Fixed

- The field for uploading your own picture is visible again.
- On iPhone, iPad and Mac the line of the chart draws itself together with the dot. Before, it was there at once.
- The panel could stay empty in Safari, depending on the order in which its files arrived.
- Photos from the phone are reduced on the device before they are sent. HEIC and photos over 15 MB work if the device can read them.

## [0.2.0] - 2026-12-26

### Added

- Statistics window: tapping a plant opens charts that draw themselves. Visible to all users.
- All users can enter "Watered"; only administrators change settings.
- "Watered" asks back if the sensor has not detected any watering in the last 12 hours.
- Compact tile with a bar and the distance until watering.
- Areas can be moved in the panel.
- Notifications per plant: one switch for each reading, battery, sensor failure and task.
- Times per person: fixed times or at once, quiet hours and combined message.
- Care tips can be translated by an AI from Home Assistant. Off by default, the original stays available.

### Changed

- One "Settings" window with recipients, default, times and general. It stays open after saving.
- "Default" is split into four topics, with less scrolling.
- It is always shown whether the default or an own value applies, with a way back.
- Times are listed as single points and no longer read like "from to".
- Brighter accents in dark mode.

### Fixed

- The loading circle of the species search turns in place again.

### Notes

- The translation needs an integration that offers AI tasks. Depending on the AI, it costs something.
- Notify groups and phones without a clear user follow the default times.

## [0.1.0] - 2026-12-26

- Plants with freely chosen sensors, limits, status, reason and care tasks as entities.
- Sidebar panel: tiles by area, sorting, guided setup for new plants, window with overview, chart, log and care.
- Freely configurable display per plant, own pictures, dashboard card with its own editor.
- OpenPlantbook: search species, take over picture, limits and care tips; answers are kept, the request quota is respected. Works without an account too.
- Guided connection to OpenPlantbook: the wizard explains every step and checks the sign-in.
- Notifications to phones, own groups and notify groups: per plant or as default, with preferred times, quiet hours, one combined message for several plants, buttons, own text with building blocks, preview and test.
- Reminders while a problem lasts and by schedule, also without a sensor. To-do list `todo.plant_care` with everything that is due.
- Watering is detected by the soil moisture. Several readings in a row must confirm the rise, so outliers do not count.
