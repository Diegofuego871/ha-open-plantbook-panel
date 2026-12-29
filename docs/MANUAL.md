# Open Plantbook Panel: Manual

[Deutsch](MANUAL.de.md) · [README](../README.md)

## Requirements

- Home Assistant 2026.12.1 or newer
- For notifications: the Home Assistant app on the phones
- Optional: a free OpenPlantbook account and any sensors. Both can be added later

## Installation

1. Open Settings > Marketplace and search for "Open Plantbook Panel".
2. On the page of "Open Plantbook Panel" tap "Install", then restart Home Assistant.
3. Add "Open Plantbook Panel" under Settings > Devices & services. The wizard guides you through the rest.

Only administrators can install. If the search finds nothing, use "Add from link" with `https://github.com/Diegofuego871/ha-open-plantbook-panel`. Only this way needs a connected GitHub account; if the connection is missing, the Marketplace offers "Connect GitHub".

## Connect to OpenPlantbook

OpenPlantbook is a free database of plant species. The wizard explains the same steps:

1. **Create an account** at [open.plantbook.io/register](https://open.plantbook.io/register/), or [sign in](https://open.plantbook.io/login/) with Google or GitHub.
2. **Create credentials:** after signing in, open [API keys](https://open.plantbook.io/apikey/show/); the page is also in the menu on the left. Generate credentials for OAuth2 there if there are none yet.
3. **Copy "client_id" and "client_secret"** into the wizard. The sign-in is checked when you submit.

You do not need to create a token: the integration fetches and renews it with these two values. The wizard does not accept the single API key that the page may show next to them.

**Add, change or remove it later:** Settings > Devices & services > Open Plantbook Panel > three dots > "Reconfigure".

**Quota:** OpenPlantbook allows a limited number of requests per account. The panel therefore only asks when you search and keeps the answers. When the quota is used up, it says when it goes on. Another integration with the same credentials counts too.

## Add a plant

Tap "+" in the "Plants" panel. Only the name is required.

1. **Plant:** name, area, species and picture. Search the species in OpenPlantbook or enter it yourself.
2. **Sensors:** each reading has its own choice. Soil moisture, conductivity and soil temperature usually come from the sensor in the pot; temperature, humidity, light and CO₂ may come from another device. "Take from device" fills several at once. If a sensor is missing from the list, tap "Sensor missing? Show all". With a soil moisture sensor you can have past watering searched right away: after adding, you see the finds and choose what is entered.
3. **Limits:** from OpenPlantbook, general values or your own. The origin is shown.
4. **Notifications:** who gets them, plus reminders by schedule, for other plants as well if you like.

![Sensors of a plant, soil and room climate separated](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/sensors-en.jpg)

**Battery:** several sensors are possible, the weakest counts. Under "Display" you choose how the card shows it: "Only when weak", "Symbol and percent", "Symbol only" or "Never". When it is weak, "Symbol only" shows the number too.

## Pictures

From OpenPlantbook, uploaded or taken with the camera, or by address. Move the crop with one finger; two fingers zoom and move it at the same time. On a computer use the mouse wheel or the slider. Notifications always show the whole picture. Uploaded pictures are scaled down and saved anew, which removes the location and other metadata.

The browser loads OpenPlantbook pictures directly from there. Source and licence are shown with the picture.

## Display

![Display settings with preview](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/display-en.jpg)

For each plant, with preview: full or compact, picture, Latin name, units, big value, bars, which readings in which order, battery, extra values from any entity, when the "Watered" button appears, and the colour.

**The ring around the picture** shows the big value, in the same colour as the bar:

- **Level:** full at the maximum, empty at the minimum. An empty ring with a watering can means: water now. Without a sensor it runs empty until the next scheduled watering.
- **Days:** each dash is one day until watering, at most 14. Without an estimate and for other readings the level is shown.
- **Arc:** like the bar, too low on the left, good at the top, too high on the right. The dot is the reading. Without a sensor the level is shown.

**Compact** shows a bar with both limits for the large value and the distance in words, for example "8 % left · water in about 3 days". In the last tenth of the good range it turns yellow, below it orange.

### Default for all cards

![Default card design with preview](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/cards-en.jpg)

The gear at the top of the panel, tab "Cards", sets the design for all cards. Each card follows it or has its own:

- **Follows the default:** a change applies as soon as you save. New plants always follow.
- **Own design:** in the settings of the plant under "Display" with "Customize". "Back to default" discards it.
- **"Apply default to all":** discards every own design at once, after asking.

Colour and additional values always belong to the single plant. Dashboard cards with their own display stay as they are.

## Order

The button with the arrows at the top of the panel starts arranging. Use the handle to move plants within their area and whole areas, by finger, mouse or arrow keys. The areas of Home Assistant stay as they are.

## Overview of a plant

Tapping a plant opens its window, for every user. The overview comes first, with state, readings and tasks. Under "What did you do?" you make entries: "Watered" and "Fertilized" count at once, "Add earlier" asks for the date first. What is due is filled with colour. Tapping a reading shows its statistics.

## Statistics

The second tab in the window. Choose the reading or "Watering" at the top and the period below, from 24 hours through 30 days, 3 and 6 months to one year. Up to 6 months the history shows one mean per hour, as far as Home Assistant has it, for the year one per day. The charts build up anew with every choice:

- **History** with the good range. For soil moisture a drop shows when the plant was watered. It sits at the peak of the rise, even if "Watered" was pressed hours later; the log keeps the time of the entry.
- **In the good range:** share of time, measured by the current limits. It is left out for brightness, because nights are always dark.
- **Lowest and highest value** per hour, day, week or month.
- **Watering:** how many days lay in between, from the log.

Lowest, average and highest below the history apply to the chosen period, with their date. From 30 days on, the line shows the mean per hour, for one year per day. The light band behind it reaches from the lowest to the highest value, so short spikes are visible too. Two circles mark the lowest and the highest.

![Statistics of a plant](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/detail-en.jpg)

Next to it are log and care. Only the cog opens the settings.

## Watered

The button is there for every user. It always says what you did: "Watered", "Fertilized", "Repotted", or the name of your own task, such as "Wipe leaves: done".

**Undo:** after the tap, the same button turns into "Undo", on the tile, on the card and in the window. Tapping it restores everything as it was: times, open reminders and "Remind me later". If another task is due, both buttons stand side by side. "Undo" stays until you reload the page or the plant is watered again, 12 hours at most. After that, use the log.

Every user can undo as well, in the log even a "Watered" by someone else or noticed by the sensor. Fertilizing and all other tasks are entered and undone by administrators only. A notification has no "Undo", use the log instead.

"Watered" several times within one minute counts once, even when pressed in different places. After undoing it in the log, it works again at once.

## Dashboard card

Edit the dashboard, "Add card", search for the name of the plant or "Open Plantbook". The card uses the display from the panel or has its own.

```yaml
type: custom:open-plantbook-card
device_id: 0123456789abcdef0123456789abcdef
```

If the card is missing after an update, reload the page; in the app reset the frontend cache under "Companion app" > "Troubleshooting".

## Detecting watering

A plant counts as watered when the soil moisture rises clearly within four hours, or by at least 5 percentage points when the soil was too dry before and is back in the good range afterwards. A sudden jump counts as well: when watering, the value often shoots up, falls back within minutes and stays only a few points higher. For this it must rise by about 70 % of the threshold at once and stay at least 3 points higher for half an hour.

**Each plant learns what "clearly" means.** Watering lifts the value by 8 points in one pot and by 50 in the next. That is why "Sensors" > "Watering" is set to "Automatic": when Home Assistant starts, then once a day and at once for a new sensor, the integration looks through the history of the last 180 days and puts the threshold between the usual watering and the swings without water, such as sun on the sensor. Below it you see what was learned, from what and when. "Learn again now" starts it by hand, "How the detection works" opens the explanation. As long as the history holds fewer than two waterings, 10 points apply. With "Own value" you set the threshold yourself.

So that a single wrong value does not count:

- At least **three readings in a row** must be higher, over at least 10 minutes.
- If one falls back, the check starts again.
- Pulling the sensor out and putting it back does not count: the comparison is with the value before it was in the air, even hours later.
- If the sensor stops reporting after the rise, the value counts only after two hours.
- When you choose another sensor, the comparison starts anew.

Then the reminder ends, the message disappears from the phones, the schedule starts anew, and the log shows it as detected with the values before and after. If it was wrong, undo it in the log. The number of readings is set per plant under "Sensors" > "Watering"; the detection can also be switched off.

### Detect past watering

The button "Detect past watering" applies the same check to the stored readings, up to one year back. The plant first learns anew which rise counts as watering, also right after adding it. The finds say which value applied. If the history is too short to learn from, every rise from 5 points is shown: rather one too many, because you choose. If at least two remain, it learns from your choice. For all plants at once the button is under the gear > "General" > "Watering", for one plant in its settings under "Sensors" > "Watering" and in its statistics under "Watering". You see every find with its time and values, switch off what is wrong and add the rest. In the statistics, next to it, you can add a single watering by hand. Both are for administrators only. A date before the last time only appears in the log and changes neither "last" nor the schedule; the same goes for repotting, pruning and your own tasks.

- Home Assistant keeps single readings for ten days by default, before that only an hourly mean. Older watering is therefore detected less reliably.
- If the sensor was in another pot before, those finds do not belong to this plant.

### Export data

Under the gear > "General" > "Watering" you save the readings of chosen plants as a file, to check the detection of watering and the estimated days with it. For administrators only.

1. Choose plants, "Continue".
2. Say for each rise of the soil moisture whether it was watering. Small rises that did not count as watering are listed too: they show whether the threshold is right. Leave what you are not sure about on "Don't know". The filters above show only what is open or only one plant. What was entered by hand is already answered. If a watering is missing, add it in the statistics first.
3. "Export". On the phone the share menu opens, on the computer the file is downloaded.

- **Included:** soil moisture (30 days as single readings, before that up to one year as hourly means, as far as Home Assistant has them), temperature, humidity, light and conductivity as hourly means, watering, fertilizing and repotting, limits, the settings of the detection, the species and your answers.
- **Not included:** names of plants, areas and people, recipients, entity IDs, pictures and credentials.
- The integration sends nothing. The times of watering do show roughly when someone was at home: only pass the file on to someone you would tell that.

## Days until watering

Tile, card and statistics show in how many days the soil moisture will probably reach the minimum. The statistics also give the daily loss it is based on and, if it can be narrowed down, the range in which it most likely lies. The calculation uses the readings of the last 120 days:

- How much does this pot lose per day, depending on how moist the soil is? Recent days count more than old ones.
- Has it been faster or slower than usual in the last days? This is where the weather comes in. Each pot learns how much this counts: if deviations did not last so far, they count little.
- How long did earlier dryings of this pot take? If they were faster or slower than calculated every time, the number is corrected.
- Watering does not count as drying, including small amounts and log entries. Neither does a sensor that was pulled out or stood in the sun.
- If the soil has never been as dry as the minimum, the unknown stretch uses the loss at the driest known level.

The number is based on the level of the last day, so it does not jump with every single percent. Learning happens every hour and shortly after each watering. When the weather turns, the estimate needs a few days to catch up. No weather forecast is used.

There is no number during the first two to three days of a new plant and while the moisture is still rising after watering. A wide range means: this pot dries irregularly or is not well known yet.

## Notifications

The gear at the top of the panel opens what applies to the whole house: recipients, messages, times, cards and general. "Messages" holds the defaults and is split into "Recipients", "What", "Repeat" and "Text". It says "As delivered" or "Changed" there, and "Reset" brings back the delivered values. "Save" keeps the window open.

Each plant follows the default or has its own values. It also shows which one applies; "Back to default" resets it.

### Recipients

![Own groups, phones and notify groups](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/recipients-en.jpg)

| Kind | Buttons | For |
|---|---|---|
| Phone | yes | one person |
| Own group | yes | create once, choose for every plant |
| Notify group, e.g. `notify.group_all_mobile` | no | keep using existing groups |

Buttons only work for users who own one of the receiving phones. Home Assistant does not reveal the members of notify groups, so messages arrive there without buttons.

### What is reported

Under "Notifications" each plant has one switch per reading, plus switches for a weak battery, a lost sensor and tasks that are due. A plant can report soil moisture but not temperature, for example. The pencil opens the details: below the minimum, above the maximum or both, and after how long.

- What is off is not reported and does not count as a problem. The value stays coloured in the panel, and a task that is due stays visible.
- An own switch only affects this reading. All others keep following the default.
- A value that wavers around the limit does not notify each time.
- **Battery weak** and **sensor lost** come once each. A lost sensor never counts as "all good" nor as "too dry".
- When you remove a sensor, its problem ends without a notification. The log says "over", without a value.

### Times per person

"Times" lists the default for all and every person who owns a phone with the Home Assistant app. Tap to open the times; "Save" applies at once and returns to the list. "Like default" discards the own times.

![Times: default and people](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/times-en.jpg)

The strip is the day from 0 to 24: every bell is a message, dark with a moon is the quiet time. A grey bell lies in the quiet hours, its message only arrives afterwards. People without own times have no strip, the topmost one applies to them.

- **At fixed times:** 09:00 and 18:00 by default, up to twelve times. Cold and heat can skip the wait. Messages go out within a minute.
- **At once:** every message arrives as soon as it is due.
- **Quiet hours:** 21:30 to 07:30 by default. Whatever piles up arrives once afterwards.
- **Combined message:** from two plants on, one message instead of many. Can be switched off.

Notify groups and phones without a clear user follow the default.

### Buttons

- **"Watered"** or **"Done"** records what the message asks for and removes it on all phones.
- **"Remind me later"** postpones by 3 hours, for all recipients. Adjustable under "Times".

### Text and picture

![Text with building blocks and preview](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/message-en.jpg)

Without your own text you get the sentence that fits the problem. Otherwise write and insert pieces: plant, area, reading, target, last watering. "Send test" sends the current draft at once, without buttons.

For the picture the phone needs an address of Home Assistant that is reachable from outside. It loads OpenPlantbook pictures directly from there.

The round icon of the sender is the picture of the plant as well, for your own photos the part you chose. Without a picture it is a seedling on the colour of the plant. A combined message shows the first picture there is. "Send the picture of the plant" switches both pictures off.

## Reminders

- **While the problem lasts:** every 24 hours by default, three times at most. Or without an end: "Until fine again".
- **By schedule:** water, fertilize, repot, prune or your own tasks. This works without a sensor.

"New reminder" asks step by step: what, how often (every 1 to 1095 days), starting when and for which plants. The whole sentence is always shown at the top, for example "Fertilize every month: Monstera and Fern. The first time today." Tapping an entry in the list opens the same window to change or remove it.

![New reminder for several plants](https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/reminder-en.jpg)

- **Several plants:** name, interval and winter break are shared and shown at each of these plants. "Done" counts per plant. "Remove" applies to all of them; to end the reminder for one plant only, deselect that plant.
- **Date:** first the chosen day counts, then the interval from the last time. A new date under "Next time?" applies to all chosen plants.
- **Winter break:** nothing comes from November to February. What would fall into that time, or was still open when it began, is due on 1 March.
- In the window of a plant a reminder is saved at once, independent of the "Save" button at the bottom.

## Translating care tips

OpenPlantbook provides the care tips in English. Under gear > "General" > "OpenPlantbook" you can have them translated into the language of your panel by an AI from Home Assistant. This is off by default.

- It needs an integration in Home Assistant that offers AI tasks (`ai_task`). Choose a specific one or the one preferred in Home Assistant.
- Only the Latin name of the species and its tips are sent. Each species is translated once and then kept. Depending on the AI, this costs something.
- If it fails, the original stays. It is only tried again when you press the button or after a restart.
- The "Care" tab says that the text comes from an AI. "Show original" shows the English text. An AI can be wrong.

## Entities

Each plant is a device. The IDs are the same in every language.

| Entity | Content |
|---|---|
| `sensor.plant_<name>_status` | `ok`, `problem`, `no_data` |
| `sensor.plant_<name>_reason` | most important reason, e.g. `moisture_low`; all of them as an attribute |
| `binary_sensor.plant_<name>_problem`, `_care_due` | for simple automations |
| `number.plant_<name>_<reading>_min`, `_max` | limits, adjustable, also for normal users |
| `sensor.plant_<name>_last_watered`, `_last_fertilized`, `_next_care` | times |
| `button.plant_<name>_watered`, `_fertilized` | confirm |
| `sensor.plant_<name>_card` | data of the dashboard card |
| `todo.plant_care` | what needs doing now, for all plants. Ticking off means done, also for normal users |

There are also counters for the whole house: plants with a problem, without readings and with care due.

## Next to Plant Monitor

Both integrations run side by side; this one changes nothing on other entities. There is no import yet: add your plants again and choose the same sensors. Then switch off the automations of the old solution, otherwise both will notify you.

## Limits

- **Delivery:** the integration learns whether a notification was handed over, not whether it arrived. Home Assistant only logs an error of the push service.
- **Phone not reachable:** if the handover clearly fails, the integration tries again after 5 minutes, 15 minutes and one hour. Without the combined message, only what failed itself comes again. If the phone does not answer at all, the notification may have arrived, and it is not repeated.
- **iPhone:** according to the app's documentation, messages can only be removed if the app was used recently.
- **Crash while sending:** saved first, then sent. In doubt a notification is dropped rather than sent twice. The next reminder still comes.
- **Conductivity** is only judged when the soil is moist enough. In dry soil the sensors read too low.
- **Rain** on the balcony counts as watering.
- **After a start** the last known state applies for up to 10 minutes until the sensors report.
- **Groups created in the interface** of Home Assistant only accept text and are not offered. Notify groups from the configuration file work.
- **Statistics of the readings** come from the Home Assistant database and go back as far as it does.

## Security

- In the panel all users may look and enter or undo "Watered"; everything else is for administrators only. The server checks this for every command. Others never receive recipients, groups or names of persons.
- The entities follow the permissions of Home Assistant: normal users can also change the limits there, tick off tasks in the to-do list and press the buttons "Watered" and "Fertilized".
- The OpenPlantbook credentials are only stored in the entry of the integration, in plain text like for any integration. They never appear in the panel, in states or in the log.
- Own pictures require a sign-in or a signed address that is valid for a short time. For notifications the Home Assistant app loads them with the sign-in of the phone.
- OpenPlantbook only receives your search and the chosen species, no readings. When pictures load, the service sees the IP address of the device showing them.
