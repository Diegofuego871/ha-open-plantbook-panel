<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/custom_components/open_plantbook_panel/brand/logo@2x.png" alt="Open Plantbook Panel" width="150"></p>

<h1 align="center">Your plants can tell you when they are thirsty.</h1>

<p align="center"><b>Open Plantbook Panel</b> watches your plants in Home Assistant: sensors, limits, a panel of its own, a dashboard card, and notifications to the people who water. One installation, no YAML.</p>

<p align="center"><a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=Diegofuego871&repository=ha-open-plantbook-panel&category=integration"><img src="https://my.home-assistant.io/badges/marketplace_repository.svg" alt="Open the repository in the Marketplace"></a></p>

<p align="center"><a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/docs/MANUAL.md"><img src="https://img.shields.io/badge/%F0%9F%93%96%20Manual-2E8B57?style=for-the-badge" alt="Manual" height="36"></a></p>

<p align="center">
<a href="https://hacs.xyz/"><img src="https://img.shields.io/badge/Marketplace-Default-41BDF5.svg" alt="Marketplace Default"></a>
<a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/releases"><img src="https://img.shields.io/github/v/release/Diegofuego871/ha-open-plantbook-panel?label=Release" alt="Latest release"></a>
<img src="https://img.shields.io/badge/Home%20Assistant-2026.12.1%2B-41BDF5.svg" alt="Home Assistant 2026.12.1+">
<a href="https://analytics.home-assistant.io/custom_integrations.json"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FDiegofuego871%2Fha-open-plantbook-panel%2Fmain%2Fbadges%2Finstalls.json" alt="Active installs (Home Assistant analytics)"></a>
<a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/LICENSE"><img src="https://img.shields.io/github/license/Diegofuego871/ha-open-plantbook-panel?label=Licence" alt="Licence: MIT"></a>
<a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/actions/workflows/tests.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-open-plantbook-panel/tests.yml?branch=main&label=Tests" alt="Tests"></a>
<a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/Diegofuego871/ha-open-plantbook-panel/validate.yml?branch=main&label=Marketplace%20%2F%20hassfest" alt="Marketplace / hassfest"></a>
</p>

<p align="center"><a href="https://www.buymeacoffee.com/Diego871" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a></p>

<p align="center"><b>English</b> · <a href="https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/README.de.md">Deutsch</a></p>

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/overview-en.jpg" alt="Tiles of five plants, grouped by area, with moisture ring, readings and the button Watered" width="100%" loading="lazy"></p>

## What you get

- **All plants at a glance.** Tiles by area with a moisture ring around the picture, in the sidebar and as a card on any dashboard.
- **Add a plant in four steps.** Name, sensors, limits, notifications. Each reading picks its own sensor: soil from the pot, climate from the room sensor, battery from wherever.
- **You decide what the card shows.** Readings, order, big value, battery, units, colour, picture, layout.
- **OpenPlantbook built in.** Search a species with preview pictures, take over picture, limits and care tips. Or use your own photo and your own limits.
- **Notifications that help.** To phones, own groups or notify groups, at each person's own times, with quiet hours, and one combined message when several plants are thirsty.
- **Watering is noticed.** When the soil moisture rises clearly and stays up, the reminder ends and the message disappears from the phones.
- **Days until watering.** Estimated from the fall of the soil moisture and adjusted to the weather of the last days.
- **One tap to log it.** "Watered" is there for everyone at home, and the same button takes a slip back at once.
- **Statistics for up to a year.** History with lowest and highest value, time in the good range and days between watering.
- **Works without sensors too.** A schedule reminds you to water, fertilize or repot, for several plants at once and with a winter break if you like.
- **Everything as entities.** Status, reason, limits, buttons and a to-do list for your automations.

## Say it your way

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/message-en.jpg" alt="Editor for the text of a notification with building blocks and preview" width="82%" loading="lazy"></p>

## Fits in your pocket

<p align="center"><img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/overview-phone-en.jpg" alt="Overview on the phone" width="24%" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/detail-phone-en.jpg" alt="Details of a plant" width="24%" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/display-phone-en.jpg" alt="Display settings" width="24%" loading="lazy"> <img src="https://raw.githubusercontent.com/Diegofuego871/ha-open-plantbook-panel/main/docs/images/message-phone-en.jpg" alt="Text of a notification" width="24%" loading="lazy"></p>

## Up and running in three steps

1. **Install.** Open Plantbook Panel is in the default catalog: the first button opens it in the Marketplace of Home Assistant. Tap "Install" and restart Home Assistant. By hand: Settings → Marketplace → search for "Open Plantbook Panel". This takes administrator rights.
2. **Add the integration** with the second button. A wizard explains how to connect to OpenPlantbook. You can also start without an account.
3. **Open "Plants" in the sidebar** and add your first plant.

<p align="center"><a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=Diegofuego871&repository=ha-open-plantbook-panel&category=integration"><img src="https://my.home-assistant.io/badges/marketplace_repository.svg" alt="Open the repository in the Marketplace"></a> <a href="https://my.home-assistant.io/redirect/config_flow_start/?domain=open_plantbook_panel"><img src="https://my.home-assistant.io/badges/config_flow_start.svg" alt="Add the integration"></a></p>

## Honest limits

- Tested in a real Home Assistant with simulated sensors and a simulated phone. How pictures and buttons behave on a real iPhone or Android phone has not been checked yet.
- Each plant learns from its history which rise counts as watering. With little history it is a general value, and you can change it per plant.
- Buttons do not work in notify groups: Home Assistant does not reveal their members. Use a group of your own instead.
- Not included yet: import from Plant Monitor, daily light integral, upload of readings to OpenPlantbook.

## Learn more

- [Manual](https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/docs/MANUAL.md): all functions, entities, limits and security
- [Changelog](https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/CHANGELOG.md)
- [Issues and ideas](https://github.com/Diegofuego871/ha-open-plantbook-panel/issues)
- License: [MIT](https://github.com/Diegofuego871/ha-open-plantbook-panel/blob/main/LICENSE). Icons: [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0). All plants shown here are drawn, all data invented.

<p align="center"><sub>An unofficial project, not affiliated with or endorsed by OpenPlantbook.</sub></p>
