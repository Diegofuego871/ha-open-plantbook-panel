# Changelog

[Deutsch](CHANGELOG.de.md)

## [0.1.0] - unreleased

- Plants with freely chosen sensors, limits, status, reason and care tasks as entities.
- Sidebar panel: tiles by area, sorting, guided setup for new plants, window with statistics, overview, log and care.
- All users see the statistics and can enter "Watered"; only administrators change settings.
- Freely configurable display per plant, own pictures, dashboard card with its own editor.
- OpenPlantbook: search species, take over picture, limits and care tips; answers are kept, the request quota is respected. Works without an account too.
- Guided connection to OpenPlantbook: the wizard explains every step and checks the sign-in.
- Notifications to phones, own groups and notify groups: per plant or as default, with buttons, own text with building blocks, preview and test.
- One switch per plant for each reading, battery, sensor failure and task.
- Times per person: fixed times or at once, quiet hours, combined message. Whoever has none follows the default.
- Care tips can be translated by an AI from Home Assistant; the original stays available.
- Reminders while a problem lasts and by schedule, also without a sensor. To-do list `todo.plant_care` with everything that is due.
- Watering is detected by the soil moisture. Several readings in a row must confirm the rise, so outliers do not count.
