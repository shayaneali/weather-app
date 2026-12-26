# My Weather App

A simple real-time weather app that shows live weather for any city, using real data from WeatherAPI.com — no demo or fake data.

## Live Demo
https://apiweatherlive.netlify.app/

## Tech Stack
- HTML5
- CSS3
- JavaScript
- WeatherAPI.com (real-time weather API)

## Features
- Search weather by city name, or press Enter to search
- Quick city buttons: Lahore, London, New York, Tokyo, Dubai, Sydney
- Favorite cities: save the shown city to a favorites list (localStorage), quick-switch between saved cities, and remove them with the × on each chip
- Share weather: a Share weather button shares a one-line summary of the shown city (temperature, condition, feels-like, humidity, wind) through the Web Share API, copying it to the clipboard where sharing is unavailable
- Condition-based background theme: the page background changes with the current condition — clear, clouds, rain, snow or thunderstorm — and resets to the default when a search fails
- Recent searches: cities you search (typed, quick-city, favorite or location) are remembered in localStorage — most recent first, up to 6, duplicates moved to the front, failed searches not recorded — and shown as chips for one-tap re-search, each removable with its ×, with a Clear search history button
- "My location" button: weather for your current coordinates
- °C / °F toggle
- Current temperature, feels-like, condition and icon
- Humidity, wind, visibility, pressure, sunrise and sunset
- Hourly forecast: the next 8 hours
- Daily forecast: 7 days on the trial plan, automatically falls back to 3 days on the free plan

## Run Locally
Open `index.html` in a browser, or serve with any static server (e.g. VS Code Live Server).

## Note on API Key
This demo uses Shayan's free WeatherAPI.com key embedded in the front-end code (`js/script.js`) for demonstration purposes only. Free plan: 100,000 calls/month, 3-day forecast after the Business trial ends on 2 Dec 2026.
