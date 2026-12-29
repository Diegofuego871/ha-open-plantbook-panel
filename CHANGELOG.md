# Changelog

[Deutsch](CHANGELOG.de.md)

## [0.11.2] - 2026-12-29

### Added

- README shows the number of active installs from the Home Assistant analytics, updated every six hours.

The integration itself does not change.

## [0.11.1] - 2026-12-29

### Changed

- Open Plantbook Panel is now in the default catalog. README and manual explain how to install it through the search of the Marketplace, a link and a GitHub account are no longer needed.
- README with a new header: installation, manual and latest release at a glance.

The integration itself does not change.

## [0.11.0] - 2026-12-28

### Added

- "Undo": after tapping "Watered" or any other button that marks something as done, the same button turns into "Undo", until the page is reloaded, 12 hours at most. It replaces the question that used to come first.
- Every user can undo "Watered", also in the log and also when someone else entered it. Until now only administrators could.

### Changed

- Tapping a plant shows the overview first, the statistics are the second tab.
- In the overview, "Watered", "Fertilized" and "Add earlier" are large keys under "What did you do?" that say what a tap does. Until now they looked like filters.
- The button says what you did: "Wipe leaves: done" for your own tasks instead of just "Done".
- Statistics: from 30 days on, the band in the history also shows short spikes, two circles mark the lowest and the highest value, and the figures below show their date. Until now they showed values that could not be seen in the line.

### Fixed

- Notifications on the iPhone: your own picture failed with "Failed to load attachment, 404".
- Undoing restores everything as it was. Until now the notification came again at once and "Remind me later" was lost.
- Of several own tasks, only the one done last could be undone.

## [0.10.0] - 2026-12-27

### Added

- Reminders on a schedule can apply to several plants. "New reminder" asks step by step: what, how often, starting when, which plants. The whole sentence is shown at the top. "Done" still counts per plant.
- You can choose the first and the next time, as a day in the calendar or with one tap.
- Winter break: no reminder from November to February, then from 1 March.

### Changed

- The list "On schedule" shows at a glance what is coming up in how many days and for which plants. Changes to it are saved at once.
- "How the detection works" is no longer a button but a quiet line to unfold below "Detect past watering".

### Notes

- Existing reminders stay, each for its one plant.
- Going back to an older version needs a backup: it cannot read the settings of this version.

## [0.9.0] - 2026-12-27

### Added

- All statistics also offer "3 months" and "6 months". The history shows hourly means there, the columns stand for one week each.
- "Sensors" has a second bar: "Devices", "Limits" and "Watering". The gear > "General" has one too: "OpenPlantbook" and "Watering".
- "Watering" shows when the plant last learned. "Learn again now" starts it by hand, "How the detection works" explains what runs when.

### Changed

- Past watering: the plant always learns first, also right after adding it, and says from which rise it counted. If the history is too short to learn from, it shows every rise from 5 instead of 10 points. It then learns from your choice.
- The button is now called "Detect past watering" and has its own icon.
- In counters the plus is right next to the field, with the unit behind it.

## [0.8.0] - 2026-12-27

### Added

- Each plant learns from its history which rise counts as watering. "Automatic" is the default, and "Sensors" shows what was learned. You can still set your own value. On four real pots the detection now finds 61 instead of 54 waterings.
- The round icon of a message is now the picture of the plant, for your own photos the part you chose. Without a picture it is a seedling on the colour of the plant. Combined messages and the test of a phone show the first picture there is.

### Notes

- Plants with the previous threshold of 10 points become automatic. Other values stay as you set them.
- Going back to an older version needs a backup: it cannot read the settings of this version.

## [0.7.3] - 2026-12-27

### Changed

- The days until watering now also look at how long earlier dryings of the same pot took. If they were faster or slower than calculated every time, the estimate is corrected. On three real pots the average error until the minimum fell from 0.71 to 0.64 days.

## [0.7.2] - 2026-12-27

### Fixed

- In the chart of the soil moisture, the drop for "Watered" now sits at the peak of the rise. Until now it sat where the button was pressed or the watering was confirmed, often hours later. Without a clear rise nearby it stays at the time of the entry.

## [0.7.1] - 2026-12-27

### Changed

- Every chapter in the settings now has its own coloured icon, both in the settings for all plants and in those of a single plant. On the phone the button of a chapter stays next to its title.

## [0.7.0] - 2026-12-27

### Added

- Reminders without an end: under "Repeat", next to "At most", there is now "Until fine again".
- When you add a plant with a soil moisture sensor, the panel asks whether to search for past watering.
- Filters when exporting: only open rises or only one plant.

### Changed

- Watering is detected more reliably, checked on real pots: a sudden jump that ends only a few points higher now counts too. Until now it did not count as watering.
- The days until watering now use 120 instead of 60 days. Each pot learns how much the last days say about the next ones.

### Fixed

- A sensor that was pulled out and put back counted as watering four hours later.

## [0.6.0] - 2026-12-27

### Added

- Export data: under "General" in the settings, the soil moisture, climate readings and watering of chosen plants can be saved as a file, without names. Before that you say for each rise whether it was watering. With such data the detection of watering and the days until watering can be checked on real pots. The integration sends nothing.

### Changed

- All windows now have the same size, including "Past watering", groups, adding a past watering and entering a species by hand. Only short questions stay small.

## [0.5.0] - 2026-12-27

### Added

- The ring around the picture has three styles: "Level", "Days" and "Arc". Set it for all cards under "Cards" or per plant under "Display".
- The search for past watering is now also in the settings: for all plants under "General", for one plant under "Sensors".
- A little surprise: tap the icon at the top left of the panel three times quickly.

### Changed

- The ring now uses the same scale and colour as the bar: full at the maximum, empty at the minimum. Until now it showed the moisture from 0 to 100 %.
- When a window stays open after saving, the "Save" button turns green and says "Saved".
- The buttons at the top of the panel are now in the order add, arrange, settings.

### Fixed

- The days until watering were too many for a pot whose soil has never been as dry as its minimum. Distance, days and daily loss now match, and the statistics no longer show two different numbers of days.
- On the iPhone, some lines of text changed their size while a window was open.
- Short names no longer break in the middle of a word on narrow compact cards.

## [0.4.0] - 2026-12-27

### Added

- Next to the days until watering, the statistics now show the range in which it most likely lies.

### Changed

- The days until watering are calculated in a new way. Small amounts of water, days without change and a pulled sensor distort the number much less, and it no longer jumps with every single percent. While the moisture is still rising after watering, no number is shown.
- Pressing "Watered" several times within a minute counts once.
- When a sensor is removed while its problem is active, the log now also shows the end.
- The status for dry soil is now called "Needs water" in Home Assistant, as in the panel. The state value for automations stays the same. "Fertilized" is spelled the same everywhere.
- Installation through the Home Assistant Marketplace, where the integration now has a category. The manual lists the fourth battery option "Symbol only" and says what users without administrator rights can operate through entities.

### Fixed

- With the combined message turned off, failed notifications were lost and delivered ones arrived twice. Each notification is now repeated on its own.
- Choosing another soil sensor no longer counts as watering.
- A task with a longer interval reports again at the right time.
- Adding older repotting, pruning or own tasks later no longer moves "Last" back.
- "Watered" and new problems are saved at once, even when sensors report very often.
- After a failed setup, notifications no longer arrive twice and the panel is no longer missing until a restart.
- Setting minimum and maximum at the same time, for example in a scene, no longer loses a value.
- Changes made while saving are no longer lost. Fast tapping creates a plant only once, and "Apply" waits until the photo is uploaded.
- Open windows stay up to date after a reload and after a restart of Home Assistant.
- The plant picture in the "Display" tab is shown in full size again.
- The statistics also draw very large numbers of readings.
- Replaced pictures and pictures of removed plants are deleted at once. Large pictures need less memory during upload.
- Unexpected answers from OpenPlantbook no longer cause errors. The login follows no redirect, the credentials only go to OpenPlantbook.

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
