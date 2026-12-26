// ====== WEATHERAPI.COM KEY (Shayan's own key, signed up with Google) ======
var API_KEY = "2f14e2cef74c4eedb69230948262511";

var unit = "metric"; // metric = Celsius, imperial = Fahrenheit
var pressureUnit = "hPa"; // hPa or inHg (pressure toggle, independent of temp units)
var currentCity = "Lahore";
var lastPressureMb = null; // last shown pressure, so the toggle re-renders without a refetch
var lastPressureIn = null;
var lastMain = null; // main city's current weather, kept for the compare view
var lastCompare = null; // compared city's current weather
var currentCityName = ""; // displayed "City, Country" of the loaded weather

// ----- favorite cities (localStorage) -----
// Saved as "City, Country" strings so quick-switch searches stay
// unambiguous (e.g. two cities with the same name in different countries).
var FAVORITES_KEY = "weather_favorite_cities";

function getFavorites() {
  try {
    var saved = JSON.parse(localStorage.getItem(FAVORITES_KEY));
    return Array.isArray(saved) ? saved.filter(function (c) { return typeof c === "string" && c; }) : [];
  } catch (e) {
    return [];
  }
}

function saveFavorites(favorites) {
  try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch (e) {}
}

function isFavorite(city) {
  return getFavorites().some(function (c) { return c.toLowerCase() === city.toLowerCase(); });
}

function renderFavorites() {
  var list = document.getElementById("favoriteList");
  var empty = document.getElementById("favoriteEmpty");
  var btn = document.getElementById("favoriteBtn");
  if (!list) return;
  var favorites = getFavorites();
  list.innerHTML = "";
  favorites.forEach(function (city) {
    var chip = document.createElement("span");
    chip.className = "favorite-chip";
    var switchBtn = document.createElement("button");
    switchBtn.type = "button";
    switchBtn.className = "favorite-city-btn";
    switchBtn.textContent = "★ " + city;
    switchBtn.title = "Show weather for " + city;
    switchBtn.addEventListener("click", function () { recordNextSearch = true; getWeather(city); });
    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "favorite-remove-btn";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove " + city + " from favorites";
    removeBtn.setAttribute("aria-label", "Remove " + city + " from favorites");
    removeBtn.addEventListener("click", function () {
      saveFavorites(getFavorites().filter(function (c) { return c.toLowerCase() !== city.toLowerCase(); }));
      renderFavorites();
    });
    chip.appendChild(switchBtn);
    chip.appendChild(removeBtn);
    list.appendChild(chip);
  });
  if (empty) empty.classList.toggle("hidden", favorites.length > 0);
  if (btn) {
    var saved = currentCityName && isFavorite(currentCityName);
    btn.textContent = saved
      ? "★ Remove " + currentCityName + " from favorites"
      : "☆ Add current city to favorites";
  }
}

// ----- recent searches (localStorage) -----
// The last cities the user actually searched, most recent first, capped
// at 6. A search is recorded only when it succeeds (see
// showCurrentWeather), under its resolved "City, Country" name, so
// failed searches and the default city on page load never appear.
// Re-searching a city moves it back to the front instead of duplicating.
var RECENT_KEY = "weather_recent_searches";
var RECENT_MAX = 6;
var recordNextSearch = false; // set by user search actions, consumed on success

function getRecentSearches() {
  try {
    var saved = JSON.parse(localStorage.getItem(RECENT_KEY));
    return Array.isArray(saved) ? saved.filter(function (c) { return typeof c === "string" && c; }).slice(0, RECENT_MAX) : [];
  } catch (e) {
    return [];
  }
}

function saveRecentSearches(recent) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, RECENT_MAX))); } catch (e) {}
}

function addRecentSearch(city) {
  if (!city) return;
  var recent = getRecentSearches().filter(function (c) { return c.toLowerCase() !== city.toLowerCase(); });
  recent.unshift(city);
  saveRecentSearches(recent);
  renderRecentSearches();
}

function renderRecentSearches() {
  var list = document.getElementById("recentList");
  var empty = document.getElementById("recentEmpty");
  var clearBtn = document.getElementById("clearRecentBtn");
  if (!list) return;
  var recent = getRecentSearches();
  list.innerHTML = "";
  recent.forEach(function (city) {
    var chip = document.createElement("span");
    chip.className = "recent-chip";
    var searchBtnEl = document.createElement("button");
    searchBtnEl.type = "button";
    searchBtnEl.className = "recent-city-btn";
    searchBtnEl.textContent = "🕘 " + city;
    searchBtnEl.title = "Search weather for " + city + " again";
    searchBtnEl.addEventListener("click", function () {
      recordNextSearch = true;
      getWeather(city);
    });
    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "recent-remove-btn";
    removeBtn.textContent = "×";
    removeBtn.title = "Remove " + city + " from recent searches";
    removeBtn.setAttribute("aria-label", "Remove " + city + " from recent searches");
    removeBtn.addEventListener("click", function () {
      saveRecentSearches(getRecentSearches().filter(function (c) { return c.toLowerCase() !== city.toLowerCase(); }));
      renderRecentSearches();
    });
    chip.appendChild(searchBtnEl);
    chip.appendChild(removeBtn);
    list.appendChild(chip);
  });
  if (empty) empty.classList.toggle("hidden", recent.length > 0);
  if (clearBtn) clearBtn.classList.toggle("hidden", recent.length === 0);
}

function toggleFavorite() {
  if (!currentCityName) {
    showMessage("Search a city first, then add it to favorites.");
    return;
  }
  var favorites = getFavorites();
  if (isFavorite(currentCityName)) {
    favorites = favorites.filter(function (c) { return c.toLowerCase() !== currentCityName.toLowerCase(); });
  } else {
    favorites.push(currentCityName);
  }
  saveFavorites(favorites);
  renderFavorites();
}

// get elements from the page
var cityInput = document.getElementById("cityInput");
var searchBtn = document.getElementById("searchBtn");
var locationBtn = document.getElementById("locationBtn");
var celsiusBtn = document.getElementById("celsiusBtn");
var fahrenheitBtn = document.getElementById("fahrenheitBtn");
var pressureHpaBtn = document.getElementById("pressureHpaBtn");
var pressureInHgBtn = document.getElementById("pressureInHgBtn");
var message = document.getElementById("message");
var weatherCard = document.getElementById("weatherCard");
var hourlySection = document.getElementById("hourlySection");
var dailySection = document.getElementById("dailySection");

// ----- helper functions -----
function tempSymbol() {
  return unit === "metric" ? "°C" : "°F";
}

// pick Celsius or Fahrenheit value from the API data
function pickTemp(celsius, fahrenheit) {
  var value = unit === "metric" ? celsius : fahrenheit;
  return Math.round(value) + tempSymbol();
}

// the API gives icon links starting with // so we add https:
function iconUrl(icon) {
  return "https:" + icon;
}

// turn "2026-11-26 14:00" into "2:00 PM"
function formatHour(timeString) {
  var hours = parseInt(timeString.split(" ")[1].split(":")[0]);
  var ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return hours + ":00 " + ampm;
}

// ----- condition-based background theme -----
// The page background follows the current condition: clear, clouds,
// rain, snow or thunderstorm. Checked in this order so that e.g.
// "Thundery outbreaks in nearby" wins over rain, and "Patchy light
// snow with thunder" still lands on thunderstorm.
function conditionTheme(conditionText) {
  var text = (conditionText || "").toLowerCase();
  if (text.indexOf("thunder") !== -1) return "thunderstorm";
  if (/snow|sleet|blizzard|ice/.test(text)) return "snow";
  if (/rain|drizzle|shower/.test(text)) return "rain";
  if (/cloud|overcast|mist|fog/.test(text)) return "clouds";
  if (/sunny|clear/.test(text)) return "clear";
  return ""; // unknown condition: keep the default background
}

function applyConditionTheme(conditionText) {
  var theme = conditionTheme(conditionText);
  if (theme) {
    document.body.setAttribute("data-condition-theme", theme);
  } else {
    document.body.removeAttribute("data-condition-theme");
  }
}

// show the stored pressure in the selected unit
function renderPressure() {
  if (lastPressureMb === null) return; // nothing loaded yet
  document.getElementById("pressure").textContent =
    pressureUnit === "hPa"
      ? lastPressureMb + " hPa"
      : lastPressureIn.toFixed(2) + " inHg";
}

function showMessage(text) {
  message.textContent = text;
  message.classList.remove("hidden");
}

function hideAll() {
  weatherCard.classList.add("hidden");
  hourlySection.classList.add("hidden");
  dailySection.classList.add("hidden");
}

// ----- show an error message from the API -----
function showError(error) {
  recordNextSearch = false; // failed searches are not remembered
  hideAll();
  document.body.removeAttribute("data-condition-theme"); // back to default background
  if (error.code === 1006) {
    showMessage("City not found. Please try a different name.");
  } else if (error.code === 2006 || error.code === 2007 || error.code === 2008) {
    showMessage("There is a problem with your API key. Check it in script.js.");
  } else {
    showMessage(error.message);
  }
}

// ----- get weather (city name OR "lat,lon") -----
function getWeather(place) {
  if (!API_KEY) {
    hideAll();
    showMessage("Please add your API key in script.js first.");
    return;
  }

  currentCity = place;
  showMessage("Loading weather...");

  var q = encodeURIComponent(place);

  // 1st API: current weather
  var currentUrl = "https://api.weatherapi.com/v1/current.json?key=" + API_KEY + "&q=" + q + "&aqi=no";
  // 2nd API: forecast (also has hourly data and sunrise/sunset)
  // Business trial gives 7 days. After the trial, the Free plan gives 3 days,
  // so if the 7-day request fails we try again with 3 days (see below).
  var forecastUrl = "https://api.weatherapi.com/v1/forecast.json?key=" + API_KEY + "&q=" + q + "&days=7&aqi=no&alerts=no";
  var forecast3Url = "https://api.weatherapi.com/v1/forecast.json?key=" + API_KEY + "&q=" + q + "&days=3&aqi=no&alerts=no";

  Promise.all([fetch(currentUrl), fetch(forecastUrl)])
    .then(function (responses) {
      return Promise.all([responses[0].json(), responses[1].json()]);
    })
    .then(function (results) {
      var current = results[0];
      var forecast = results[1];

      if (current.error) {
        showError(current.error);
        return;
      }
      if (forecast.error) {
        // fall back to the Free plan's 3-day forecast
        return fetch(forecast3Url)
          .then(function (r) { return r.json(); })
          .then(function (forecast3) {
            if (forecast3.error) {
              showError(forecast3.error);
              return;
            }
            showCurrentWeather(current, forecast3);
            showHourly(forecast3);
            showDaily(forecast3);
          });
      }

      showCurrentWeather(current, forecast);
      showHourly(forecast);
      showDaily(forecast);
    })
    .catch(function (error) {
      console.log(error);
      recordNextSearch = false;
      hideAll();
      showMessage("Something went wrong. Check your internet connection.");
    });
}

// ----- compare cities: fetch a second city's current weather and show
// both cities' temperature and conditions side by side -----
function renderCompare() {
  if (!lastMain || !lastCompare) return;
  document.getElementById("compareMainName").textContent = lastMain.name;
  document.getElementById("compareMainIcon").src = iconUrl(lastMain.icon);
  document.getElementById("compareMainTemp").textContent = pickTemp(lastMain.temp_c, lastMain.temp_f);
  document.getElementById("compareMainDesc").textContent = lastMain.condition;
  document.getElementById("compareOtherName").textContent = lastCompare.name;
  document.getElementById("compareOtherIcon").src = iconUrl(lastCompare.icon);
  document.getElementById("compareOtherTemp").textContent = pickTemp(lastCompare.temp_c, lastCompare.temp_f);
  document.getElementById("compareOtherDesc").textContent = lastCompare.condition;
  document.getElementById("compareSection").classList.remove("hidden");
}

function getCompareWeather(place) {
  if (!API_KEY) {
    document.getElementById("compareMessage").textContent = "Please add your API key in script.js first.";
    return;
  }
  if (!lastMain) {
    document.getElementById("compareMessage").textContent = "Search a city first, then compare.";
    return;
  }
  document.getElementById("compareMessage").textContent = "Loading comparison...";
  var url = "https://api.weatherapi.com/v1/current.json?key=" + API_KEY + "&q=" + encodeURIComponent(place) + "&aqi=no";
  fetch(url)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data.error) {
        document.getElementById("compareMessage").textContent =
          data.error.code === 1006 ? "Compare city not found. Please try a different name." : data.error.message;
        return;
      }
      lastCompare = {
        name: data.location.name + ", " + data.location.country,
        temp_c: data.current.temp_c,
        temp_f: data.current.temp_f,
        condition: data.current.condition.text,
        icon: data.current.condition.icon
      };
      document.getElementById("compareMessage").textContent = "";
      renderCompare();
    })
    .catch(function (error) {
      console.log(error);
      document.getElementById("compareMessage").textContent = "Something went wrong. Check your internet connection.";
    });
}

// ----- show the main card -----
function showCurrentWeather(data, forecast) {
  var cur = data.current;
  var astro = forecast.forecast.forecastday[0].astro;

  currentCityName = data.location.name + ", " + data.location.country;
  document.getElementById("cityName").textContent = currentCityName;
  renderFavorites(); // keep the add/remove favorite button in step with the shown city
  if (recordNextSearch) {
    recordNextSearch = false;
    addRecentSearch(currentCityName); // remember this searched city for one-tap re-search
  }
  document.getElementById("description").textContent = cur.condition.text;
  applyConditionTheme(cur.condition.text); // background follows the condition
  document.getElementById("icon").src = iconUrl(cur.condition.icon);
  document.getElementById("temp").textContent = pickTemp(cur.temp_c, cur.temp_f);
  document.getElementById("feelsLike").textContent = "Feels like " + pickTemp(cur.feelslike_c, cur.feelslike_f);
  document.getElementById("humidity").textContent = cur.humidity + "%";

  if (unit === "metric") {
    document.getElementById("wind").textContent = cur.wind_kph + " km/h";
    document.getElementById("visibility").textContent = cur.vis_km + " km";
  } else {
    document.getElementById("wind").textContent = cur.wind_mph + " mph";
    document.getElementById("visibility").textContent = cur.vis_miles + " mi";
  }

  lastPressureMb = cur.pressure_mb;
  lastPressureIn = cur.pressure_in;
  renderPressure();
  // Dew point follows the selected temperature unit (°C / °F).
  document.getElementById("dewPoint").textContent = pickTemp(cur.dewpoint_c, cur.dewpoint_f);
  document.getElementById("sunrise").textContent = astro.sunrise;
  document.getElementById("sunset").textContent = astro.sunset;

  lastMain = {
    name: data.location.name + ", " + data.location.country,
    temp_c: cur.temp_c,
    temp_f: cur.temp_f,
    feelslike_c: cur.feelslike_c,
    feelslike_f: cur.feelslike_f,
    humidity: cur.humidity,
    wind_kph: cur.wind_kph,
    wind_mph: cur.wind_mph,
    condition: cur.condition.text,
    icon: cur.condition.icon
  };
  renderCompare(); // keep the compare view in step when the main city changes

  message.classList.add("hidden");
  weatherCard.classList.remove("hidden");
}

// ----- hourly forecast (next 8 hours) -----
function showHourly(data) {
  var hourlyDiv = document.getElementById("hourly");
  hourlyDiv.innerHTML = "";

  // put today's and tomorrow's hours in one list
  var allHours = [];
  var days = data.forecast.forecastday;
  for (var d = 0; d < days.length; d++) {
    for (var h = 0; h < days[d].hour.length; h++) {
      allHours.push(days[d].hour[h]);
    }
  }

  // only show hours that haven't passed yet
  var nowEpoch = data.location.localtime_epoch;
  var count = 0;

  for (var i = 0; i < allHours.length; i++) {
    var item = allHours[i];
    if (item.time_epoch >= nowEpoch - 3600 && count < 8) {
      count++;
      hourlyDiv.innerHTML +=
        '<div class="mini-card">' +
          "<p>" + formatHour(item.time) + "</p>" +
          '<img src="' + iconUrl(item.condition.icon) + '">' +
          "<p><b>" + pickTemp(item.temp_c, item.temp_f) + "</b></p>" +
        "</div>";
    }
  }
  hourlySection.classList.remove("hidden");
}

// ----- daily forecast -----
function showDaily(data) {
  var dailyDiv = document.getElementById("daily");
  dailyDiv.innerHTML = "";
  var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var days = data.forecast.forecastday;

  for (var i = 0; i < days.length; i++) {
    var day = days[i];
    // add "T12:00:00" so the day doesn't shift because of timezones
    var date = new Date(day.date + "T12:00:00");

    dailyDiv.innerHTML +=
      '<div class="mini-card">' +
        "<p>" + names[date.getDay()] + "</p>" +
        '<img src="' + iconUrl(day.day.condition.icon) + '">' +
        "<p><b>" + pickTemp(day.day.maxtemp_c, day.day.maxtemp_f) + "</b></p>" +
        "<p>" + pickTemp(day.day.mintemp_c, day.day.mintemp_f) + "</p>" +
      "</div>";
  }
  dailySection.classList.remove("hidden");
}

// ====== BUTTON EVENTS ======
searchBtn.addEventListener("click", function () {
  var city = cityInput.value.trim();
  if (city === "") {
    showMessage("Please type a city name.");
    return;
  }
  recordNextSearch = true;
  getWeather(city);
});

// pressing Enter also searches
cityInput.addEventListener("keypress", function (e) {
  if (e.key === "Enter") {
    searchBtn.click();
  }
});

locationBtn.addEventListener("click", function () {
  if (!navigator.geolocation) {
    showMessage("Your browser does not support location.");
    return;
  }
  showMessage("Getting your location...");
  navigator.geolocation.getCurrentPosition(
    function (position) {
      // WeatherAPI accepts "lat,lon" as the place
      recordNextSearch = true;
      getWeather(position.coords.latitude + "," + position.coords.longitude);
    },
    function () {
      showMessage("Location blocked. Please allow location or search a city.");
    }
  );
});

// quick city buttons
var cityButtons = document.getElementsByClassName("city-btn");
for (var i = 0; i < cityButtons.length; i++) {
  cityButtons[i].addEventListener("click", function () {
    recordNextSearch = true;
    getWeather(this.textContent);
  });
}

// compare button + Enter key in the compare box
var compareInput = document.getElementById("compareInput");
document.getElementById("compareBtn").addEventListener("click", function () {
  var city = compareInput.value.trim();
  if (city === "") {
    document.getElementById("compareMessage").textContent = "Please type a second city name.";
    return;
  }
  getCompareWeather(city);
});
compareInput.addEventListener("keypress", function (e) {
  if (e.key === "Enter") {
    document.getElementById("compareBtn").click();
  }
});

// unit buttons
celsiusBtn.addEventListener("click", function () {
  unit = "metric";
  celsiusBtn.classList.add("active");
  fahrenheitBtn.classList.remove("active");
  getWeather(currentCity);
  renderCompare(); // refresh the compare temps in the new unit without waiting for the refetch
});

fahrenheitBtn.addEventListener("click", function () {
  unit = "imperial";
  fahrenheitBtn.classList.add("active");
  celsiusBtn.classList.remove("active");
  getWeather(currentCity);
  renderCompare(); // refresh the compare temps in the new unit without waiting for the refetch
});

// pressure unit buttons (hPa / inHg) — re-render the stored value, no refetch
pressureHpaBtn.addEventListener("click", function () {
  pressureUnit = "hPa";
  pressureHpaBtn.classList.add("active");
  pressureInHgBtn.classList.remove("active");
  renderPressure();
});

pressureInHgBtn.addEventListener("click", function () {
  pressureUnit = "inHg";
  pressureInHgBtn.classList.add("active");
  pressureHpaBtn.classList.remove("active");
  renderPressure();
});

// favorite cities: add/remove the shown city, chips quick-switch
document.getElementById("favoriteBtn").addEventListener("click", toggleFavorite);
renderFavorites();

// recent searches: chips re-search with one tap; clear wipes the history
document.getElementById("clearRecentBtn").addEventListener("click", function () {
  saveRecentSearches([]);
  renderRecentSearches();
});
renderRecentSearches();

// ----- share weather: one-line summary of the shown city, sent through
// the Web Share API where available and copied to the clipboard otherwise.
function weatherSummary() {
  if (!lastMain) return "";
  var wind = unit === "metric"
    ? lastMain.wind_kph + " km/h"
    : lastMain.wind_mph + " mph";
  return lastMain.name + ": " + pickTemp(lastMain.temp_c, lastMain.temp_f) +
    ", " + lastMain.condition +
    " (feels like " + pickTemp(lastMain.feelslike_c, lastMain.feelslike_f) + ")" +
    ", humidity " + lastMain.humidity + "%, wind " + wind +
    " — via My Weather App";
}

function setShareStatus(text) {
  var el = document.getElementById("shareStatus");
  if (el) el.textContent = text;
}

function copySummary(summary) {
  function done() { setShareStatus("Weather summary copied — paste it anywhere to share."); }
  function failed() { setShareStatus(summary); } // last resort: show it to copy by hand
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(summary).then(done, function () {
      copySummaryFallback(summary, done, failed);
    });
  } else {
    copySummaryFallback(summary, done, failed);
  }
}

function copySummaryFallback(summary, done, failed) {
  var area = document.createElement("textarea");
  area.value = summary;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  var ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  document.body.removeChild(area);
  if (ok) done(); else failed();
}

function shareWeather() {
  var summary = weatherSummary();
  if (!summary) {
    setShareStatus("Search a city first, then share its weather.");
    return;
  }
  if (navigator.share) {
    navigator.share({ title: "Weather in " + lastMain.name, text: summary })
      .then(function () { setShareStatus(""); })
      .catch(function (error) {
        // User closing the share sheet is not an error to report; any
        // other failure falls back to copying the summary instead.
        if (error && error.name === "AbortError") return;
        copySummary(summary);
      });
  } else {
    copySummary(summary);
  }
}

document.getElementById("shareBtn").addEventListener("click", shareWeather);

// load default city when page opens
getWeather("Lahore");

// Daily tip, moon phase, day/night indicator, print report.
(function(){
 const tips=["Carry water on hot days.","Check the hourly forecast before travelling.","Dress in layers when temperatures swing.","Keep an umbrella handy when rain is likely.","Use sunscreen even on cloudy days.","Windy day? Secure loose items outside.","Cold morning? Warm up before exercise."];
 const now=new Date(), start=new Date(now.getFullYear(),0,0);
 const day=Math.floor((now-start)/86400000);
 const tip=document.getElementById("dailyTip"); if(tip)tip.textContent="💡 Daily tip: "+tips[day%tips.length];
 const synodic=29.53058867, known=Date.UTC(2000,0,6,18,14);
 const age=((now-known)/86400000)%synodic, illum=Math.round((1-Math.cos(2*Math.PI*age/synodic))/2*100);
 const names=["New Moon","Waxing Crescent","First Quarter","Waxing Gibbous","Full Moon","Waning Gibbous","Last Quarter","Waning Crescent"];
 const moon=document.getElementById("moonPhase"); if(moon)moon.textContent="🌙 Moon phase: "+names[Math.floor(((age/synodic)*8)+0.5)%8]+" ("+illum+"% illuminated)";
 function parseTime(s){const m=(s||"").match(/(\d+):(\d+)\s*(AM|PM)/i);if(!m)return null;let h=+m[1]%12;if(/PM/i.test(m[3]))h+=12;return h*60+ +m[2];}
 function dayNight(){const el=document.getElementById("dayNight");if(!el)return;const d=new Date(),mins=d.getHours()*60+d.getMinutes();
  const sr=parseTime(document.getElementById("sunrise")?.textContent), ss=parseTime(document.getElementById("sunset")?.textContent);
  const dayTime=(sr!==null&&ss!==null)?(mins>=sr&&mins<ss):(d.getHours()>=6&&d.getHours()<18);
  el.textContent=dayTime?"☀️ Daytime":"🌙 Night-time";}
 dayNight(); setInterval(dayNight,60000);
 document.getElementById("printReportBtn")?.addEventListener("click",()=>window.print());
})();

