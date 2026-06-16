// App Data & Coordinates
const ports = {
  departure: {
    busan: { name: "부산항 (Busan, KR)", lat: 35.10, lon: 129.04 },
    shanghai: { name: "상하이항 (Shanghai, CN)", lat: 31.23, lon: 121.47 },
    tokyo: { name: "도쿄항 (Tokyo, JP)", lat: 35.68, lon: 139.76 }
  },
  arrival: {
    rotterdam: { name: "로테르담항 (Rotterdam, NL)", lat: 51.92, lon: 4.48 },
    london: { name: "런던항 (London, UK)", lat: 51.50, lon: -0.12 },
    hamburg: { name: "함부르크항 (Hamburg, DE)", lat: 53.55, lon: 9.99 }
  }
};

// Suez Canal Waypoints for Southern Route (drawing realistic path)
const southernBaseWaypoints = [
  { lat: 24.0, lon: 119.0 },  // Taiwan Strait
  { lat: 12.0, lon: 112.0 },  // South China Sea
  { lat: 5.5, lon: 96.0 },    // Malacca Strait
  { lat: 6.0, lon: 80.0 },    // Southern Sri Lanka
  { lat: 12.0, lon: 60.0 },   // Arabian Sea
  { lat: 12.2, lon: 44.0 },   // Gulf of Aden
  { lat: 20.0, lon: 38.5 },   // Red Sea
  { lat: 29.9, lon: 32.5 },   // Suez Canal
  { lat: 34.0, lon: 24.0 },   // Mediterranean (South of Crete)
  { lat: 35.9, lon: -5.6 },   // Gibraltar Strait
  { lat: 40.0, lon: -10.0 },  // Portugal Coast
  { lat: 47.0, lon: -6.0 },   // Bay of Biscay
  { lat: 50.0, lon: -1.5 }    // English Channel
];

// Northern Sea Route Waypoints for Arctic Route (drawing realistic path)
const arcticBaseWaypoints = [
  { lat: 45.5, lon: 142.0 },  // Sea of Japan / La Perouse Strait
  { lat: 56.0, lon: 163.0 },  // East of Kamchatka
  { lat: 66.0, lon: 191.0 },  // Bering Strait
  { lat: 74.0, lon: 180.0 },  // East Siberian Sea
  { lat: 76.0, lon: 130.0 },  // Laptev Sea
  { lat: 75.0, lon: 80.0 },   // Kara Sea
  { lat: 72.0, lon: 40.0 },   // Barents Sea
  { lat: 71.5, lon: 25.0 },   // North Cape (Norway)
  { lat: 62.0, lon: 5.0 }     // Norwegian Sea
];

// Global Dashboard State variables
let mapInstance = null;
let arcticPolyline = null;
let southernPolyline = null;
let markers = [];
let chartInstances = {};

// Local On-screen Error Tracer
function showOnScreenError(err) {
  console.error("Caught Local Exception:", err);
  const overlay = document.getElementById('debug-overlay');
  const errMsg = document.getElementById('debug-err-msg');
  if (overlay && errMsg) {
    overlay.style.display = 'block';
    errMsg.textContent = `[로컬 감지 에러]\n메시지: ${err.message}\n라인: ${err.stack ? err.stack.split('\n')[1] : 'unknown'}\n스택:\n${err.stack}`;
  }
}

// Initialize application on load
window.addEventListener('DOMContentLoaded', () => {
  try {
    // Initialize Lucide Icons
    lucide.createIcons();
    
    // Set current time / date badge
    updateDateTimeBadge();
    setInterval(updateDateTimeBadge, 60000);

    // Setup slider event listeners
    setupSliderListeners();

    // Initialize Map
    initMap();

    // Initial Calculation & Drawing
    calculateEconomics();

    // Calculate Button click
    document.getElementById('btn-calculate').addEventListener('click', () => {
      try {
        calculateEconomics();
        triggerMetricsFeedback();
      } catch (e) {
        showOnScreenError(e);
      }
    });
    
    // Recalculate on port change
    document.getElementById('departure-port').addEventListener('change', () => {
      try {
        calculateEconomics();
      } catch (e) {
        showOnScreenError(e);
      }
    });
    
    document.getElementById('arrival-port').addEventListener('change', () => {
      try {
        calculateEconomics();
      } catch (e) {
        showOnScreenError(e);
      }
    });
  } catch (err) {
    showOnScreenError(err);
  }
});

// Update current system timestamp
function updateDateTimeBadge() {
  try {
    const now = new Date();
    const options = { 
      year: 'numeric', 
      month: '2-digit', 
      day: '2-digit', 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit',
      hour12: false, 
      timeZone: 'Asia/Seoul' 
    };
    const formatter = new Intl.DateTimeFormat('ko-KR', options);
    document.getElementById('current-time').textContent = formatter.format(now).replace(/\. /g, '-').replace('.', '') + ' (KST)';
  } catch (e) {
    console.error("Time update failed", e);
  }
}

// Bind sliders to update their numeric labels in real time
function setupSliderListeners() {
  try {
    const speedSlider = document.getElementById('vessel-speed');
    const speedVal = document.getElementById('speed-val');
    speedSlider.addEventListener('input', () => {
      speedVal.textContent = parseFloat(speedSlider.value).toFixed(1) + ' kts';
    });

    const fuelSlider = document.getElementById('fuel-consumption');
    const fuelVal = document.getElementById('fuel-consumption-val');
    fuelSlider.addEventListener('input', () => {
      fuelVal.textContent = parseFloat(fuelSlider.value).toFixed(1) + ' 톤';
    });

    const priceSlider = document.getElementById('fuel-price');
    const priceVal = document.getElementById('fuel-price-val');
    priceSlider.addEventListener('input', () => {
      priceVal.textContent = '$' + parseInt(priceSlider.value).toLocaleString() + '/톤';
    });

    // Ice melting slider & Feasibility Gauge logic
    const iceSlider = document.getElementById('ice-melting');
    const iceVal = document.getElementById('ice-melting-val');
    const feasibilityIndex = document.getElementById('feasibility-index');
    const feasibilityFill = document.getElementById('feasibility-fill');
    
    iceSlider.addEventListener('input', () => {
      const value = parseInt(iceSlider.value);
      iceVal.textContent = value + '%';
      
      feasibilityIndex.textContent = value + '%';
      feasibilityFill.style.width = value + '%';
      
      if (value < 30) {
        feasibilityFill.style.background = 'linear-gradient(90deg, #b00020, #e65100)';
      } else if (value < 60) {
        feasibilityFill.style.background = 'linear-gradient(90deg, #e65100, #ffd600)';
      } else {
        feasibilityFill.style.background = 'linear-gradient(90deg, #005f73, #00e5ff)';
      }
    });
  } catch (err) {
    showOnScreenError(err);
  }
}

// Setup Leaflet Map
function initMap() {
  try {
    mapInstance = L.map('map', {
      center: [45.0, 60.0],
      zoom: 2,
      minZoom: 2,
      maxZoom: 9,
      worldCopyJump: true
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(mapInstance);
  } catch (err) {
    showOnScreenError(err);
  }
}

// Harversine Distance Formula
function calculateHaversine(lat1, lon1, lat2, lon2) {
  const R = 6371; 
  const rLat1 = lat1 * Math.PI / 180;
  const rLat2 = lat2 * Math.PI / 180;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(rLat1) * Math.cos(rLat2) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
            
  const c = 2 * Math.asin(Math.sqrt(a));
  return R * c;
}

// Core Simulation Calculations
function calculateEconomics() {
  try {
    // 1. Gather input values
    const depKey = document.getElementById('departure-port').value;
    const arrKey = document.getElementById('arrival-port').value;
    
    const depPort = ports.departure[depKey];
    const arrPort = ports.arrival[arrKey];

    if (!depPort || !arrPort) {
      throw new Error(`Port configuration not found. dep: ${depKey}, arr: ${arrKey}`);
    }

    const speedKnot = parseFloat(document.getElementById('vessel-speed').value);
    const fuelPerDay = parseFloat(document.getElementById('fuel-consumption').value);
    const fuelPrice = parseFloat(document.getElementById('fuel-price').value);
    const iceMelting = parseInt(document.getElementById('ice-melting').value);

    // 2. Distance calculations
    const rawHaversine = calculateHaversine(depPort.lat, depPort.lon, arrPort.lat, arrPort.lon);
    const distArctic = Math.round(rawHaversine);

    let distSouthern = 22000;
    if (depKey !== 'busan' || arrKey !== 'rotterdam') {
      const baseHaversine = calculateHaversine(35.10, 129.04, 51.92, 4.48);
      const scaleFactor = rawHaversine / baseHaversine;
      distSouthern = Math.round(22000 * scaleFactor);
    }

    // 3. Travel Time (days)
    const speedKmh = speedKnot * 1.852;
    const hoursPerDay = 24;
    
    let speedArcticPenaltyFactor = 1.0;
    if (iceMelting < 30) {
      speedArcticPenaltyFactor = 0.65;
    } else if (iceMelting < 60) {
      speedArcticPenaltyFactor = 0.85;
    }
    
    const effectiveArcticSpeedKmh = speedKmh * speedArcticPenaltyFactor;

    const timeArctic = distArctic / (effectiveArcticSpeedKmh * hoursPerDay);
    const timeSouthern = distSouthern / (speedKmh * hoursPerDay);

    // 4. Fuel Consumed (tons)
    const fuelArctic = timeArctic * fuelPerDay;
    const fuelSouthern = timeSouthern * fuelPerDay;

    // 5. Fuel Cost ($)
    let extraIcebreakerFee = 0;
    if (iceMelting < 30) {
      extraIcebreakerFee = 180000;
    } else if (iceMelting < 60) {
      extraIcebreakerFee = 80000;
    }

    const costArctic = (fuelArctic * fuelPrice) + extraIcebreakerFee;
    const costSouthern = fuelSouthern * fuelPrice;

    // 6. Carbon Emissions (CO2 tons)
    const co2Arctic = fuelArctic * 3.114;
    const co2Southern = fuelSouthern * 3.114;

    // 7. Savings calculations
    const savedDist = distSouthern - distArctic;
    const savedTime = timeSouthern - timeArctic;
    const savedCost = costSouthern - costArctic;
    const savedCo2 = co2Southern - co2Arctic;

    // Update UI Elements
    updateUI({
      distArctic, distSouthern, savedDist,
      timeArctic, timeSouthern, savedTime,
      costArctic, costSouthern, savedCost,
      co2Arctic, co2Southern, savedCo2,
      speedArcticPenaltyFactor, extraIcebreakerFee, iceMelting
    });

    // Draw Polylines on Leaflet
    drawRoutes(depPort, arrPort);

    // Update Charts
    updateCharts(
      [distArctic, distSouthern],
      [timeArctic, timeSouthern],
      [costArctic, costSouthern],
      [co2Arctic, co2Southern]
    );

    // Generate Dynamic AI Report
    generateAIReport({
      depName: depPort.name.split(" (")[0],
      arrName: arrPort.name.split(" (")[0],
      distArctic, distSouthern, savedDist,
      timeArctic, timeSouthern, savedTime,
      costArctic, costSouthern, savedCost,
      co2Arctic, co2Southern, savedCo2,
      iceMelting, speedArcticPenaltyFactor, extraIcebreakerFee
    });
  } catch (err) {
    showOnScreenError(err);
  }
}

// Visual updates of numeric DOM values
function updateUI(data) {
  try {
    document.getElementById('dist-arctic').textContent = data.distArctic.toLocaleString() + ' km';
    document.getElementById('dist-southern').textContent = data.distSouthern.toLocaleString() + ' km';
    
    const savedDistEl = document.getElementById('saving-dist');
    const savedDistWrap = document.getElementById('saving-dist-wrap');
    if (data.savedDist > 0) {
      savedDistEl.textContent = `${data.savedDist.toLocaleString()} km 단축`;
      savedDistWrap.className = 'metric-saving text-cyan show';
    } else {
      savedDistEl.textContent = `${Math.abs(data.savedDist).toLocaleString()} km 증가`;
      savedDistWrap.className = 'metric-saving text-red show';
    }

    document.getElementById('time-arctic').textContent = data.timeArctic.toFixed(1) + ' 일';
    document.getElementById('time-southern').textContent = data.timeSouthern.toFixed(1) + ' 일';

    const savedTimeEl = document.getElementById('saving-time');
    const savedTimeWrap = document.getElementById('saving-time-wrap');
    if (data.savedTime > 0) {
      savedTimeEl.textContent = `${data.savedTime.toFixed(1)} 일 감소`;
      savedTimeWrap.className = 'metric-saving text-green show';
    } else {
      savedTimeEl.textContent = `${Math.abs(data.savedTime).toFixed(1)} 일 증가`;
      savedTimeWrap.className = 'metric-saving text-red show';
    }

    document.getElementById('cost-arctic').textContent = '$' + Math.round(data.costArctic).toLocaleString();
    document.getElementById('cost-southern').textContent = '$' + Math.round(data.costSouthern).toLocaleString();

    const savedCostEl = document.getElementById('saving-cost');
    const savedCostWrap = document.getElementById('saving-cost-wrap');
    if (data.savedCost > 0) {
      savedCostEl.textContent = `$${Math.round(data.savedCost).toLocaleString()} 절감`;
      savedCostWrap.className = 'metric-saving text-yellow show';
    } else {
      savedCostEl.textContent = `$${Math.round(Math.abs(data.savedCost)).toLocaleString()} 추가`;
      savedCostWrap.className = 'metric-saving text-red show';
    }

    document.getElementById('co2-arctic').textContent = Math.round(data.co2Arctic).toLocaleString() + ' 톤';
    document.getElementById('co2-southern').textContent = Math.round(data.co2Southern).toLocaleString() + ' 톤';

    const savedCo2El = document.getElementById('saving-co2');
    const savedCo2Wrap = document.getElementById('saving-co2-wrap');
    if (data.savedCo2 > 0) {
      savedCo2El.textContent = `${Math.round(data.savedCo2).toLocaleString()} 톤 감소`;
      savedCo2Wrap.className = 'metric-saving text-purple show';
    } else {
      savedCo2El.textContent = `${Math.round(Math.abs(data.savedCo2)).toLocaleString()} 톤 증가`;
      savedCo2Wrap.className = 'metric-saving text-red show';
    }
  } catch (err) {
    showOnScreenError(err);
  }
}

// Flash metrics cards for instant graphical response
function triggerMetricsFeedback() {
  try {
    const metricValues = document.querySelectorAll('.route-value, .metric-saving');
    metricValues.forEach(el => {
      el.classList.remove('value-updated');
      void el.offsetWidth;
      el.classList.add('value-updated');
    });
  } catch (e) {
    console.error("Feedback animation failed", e);
  }
}

// Renders route lines on Leaflet Map
function drawRoutes(depPort, arrPort) {
  try {
    if (!mapInstance) {
      console.warn("Map instance is not initialized yet.");
      return;
    }

    // Clear old layers/markers
    if (arcticPolyline) mapInstance.removeLayer(arcticPolyline);
    if (southernPolyline) mapInstance.removeLayer(southernPolyline);
    markers.forEach(m => mapInstance.removeLayer(m));
    markers = [];

    // Generate paths dynamically matching selected departure & arrival ports
    const southernLineCoords = [
      [depPort.lat, depPort.lon],
      ...southernBaseWaypoints.map(w => [w.lat, w.lon]),
      [arrPort.lat, arrPort.lon]
    ];

    const arcticLineCoords = [
      [depPort.lat, depPort.lon],
      ...arcticBaseWaypoints.map(w => [w.lat, w.lon])
    ];

    let adjustedArrLon = arrPort.lon;
    arcticLineCoords.push([arrPort.lat, adjustedArrLon]);

    // Leaflet drawing options
    southernPolyline = L.polyline(southernLineCoords, {
      color: 'var(--color-southern)',
      weight: 4,
      opacity: 0.8,
      dashArray: '10, 5',
      lineCap: 'round',
      lineJoin: 'round',
      className: 'route-line-southern'
    }).addTo(mapInstance);

    arcticPolyline = L.polyline(arcticLineCoords, {
      color: 'var(--color-arctic)',
      weight: 4,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round',
      className: 'route-line-arctic'
    }).addTo(mapInstance);

    // Markers
    const departureIcon = L.divIcon({
      className: 'custom-map-marker dep-marker',
      html: `<div class="marker-circle bg-green-pulse"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    const arrivalIcon = L.divIcon({
      className: 'custom-map-marker arr-marker',
      html: `<div class="marker-circle bg-red-pulse"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    const depMarker = L.marker([depPort.lat, depPort.lon], { icon: departureIcon })
      .bindPopup(`<b>출발항: ${depPort.name}</b><br>위도: ${depPort.lat}&deg;, 경도: ${depPort.lon}&deg;`)
      .addTo(mapInstance);
      
    const arrMarker = L.marker([arrPort.lat, arrPort.lon], { icon: arrivalIcon })
      .bindPopup(`<b>도착항: ${arrPort.name}</b><br>위도: ${arrPort.lat}&deg;, 경도: ${arrPort.lon}&deg;`)
      .addTo(mapInstance);

    markers.push(depMarker, arrMarker);

    // Fit view bounds to fit both routes
    const bounds = L.latLngBounds([depPort.lat, depPort.lon], [arrPort.lat, arrPort.lon]);
    bounds.extend([78.0, 100.0]);
    mapInstance.fitBounds(bounds, { padding: [40, 40] });
  } catch (err) {
    showOnScreenError(err);
  }
}

// Chart.js implementation and dynamic updates
function updateCharts(dist, time, cost, co2) {
  try {
    if (typeof Chart === 'undefined') {
      console.warn("Chart.js library is not loaded yet.");
      return;
    }

    // Note: Canvas API cannot parse CSS variables — use literal hex/rgba values only
    const ARCTIC_COLOR = '#00e5ff';
    const SOUTHERN_COLOR = '#ff3860';

    const chartConfigs = [
      {
        id: 'chart-distance',
        label: '항해 거리 (km)',
        data: dist,
        colors: [ARCTIC_COLOR, SOUTHERN_COLOR],
        glows: ['rgba(0, 229, 255, 0.4)', 'rgba(255, 56, 96, 0.4)']
      },
      {
        id: 'chart-time',
        label: '운항 시간 (일)',
        data: time.map(t => parseFloat(t.toFixed(1))),
        colors: ['#00e676', SOUTHERN_COLOR],
        glows: ['rgba(0, 230, 118, 0.4)', 'rgba(255, 56, 96, 0.4)']
      },
      {
        id: 'chart-cost',
        label: '연료비 및 운항비 ($)',
        data: cost.map(c => Math.round(c)),
        colors: ['#ffd600', SOUTHERN_COLOR],
        glows: ['rgba(255, 214, 0, 0.4)', 'rgba(255, 56, 96, 0.4)']
      },
      {
        id: 'chart-co2',
        label: '탄소 배출량 (CO₂ 톤)',
        data: co2.map(c => Math.round(c)),
        colors: ['#d500f9', SOUTHERN_COLOR],
        glows: ['rgba(213, 0, 249, 0.4)', 'rgba(255, 56, 96, 0.4)']
      }
    ];

    chartConfigs.forEach(cfg => {
      const ctx = document.getElementById(cfg.id).getContext('2d');
      
      const gradArctic = ctx.createLinearGradient(0, 0, 0, 150);
      gradArctic.addColorStop(0, cfg.colors[0]);
      gradArctic.addColorStop(1, 'rgba(12, 22, 42, 0.2)');

      const gradSouthern = ctx.createLinearGradient(0, 0, 0, 150);
      gradSouthern.addColorStop(0, cfg.colors[1]);
      gradSouthern.addColorStop(1, 'rgba(12, 22, 42, 0.2)');

      const chartData = {
        labels: ['북극항로 (NSR)', '남방항로 (Suez)'],
        datasets: [{
          label: cfg.label,
          data: cfg.data,
          backgroundColor: [gradArctic, gradSouthern],
          borderColor: [cfg.colors[0], cfg.colors[1]],
          borderWidth: 2,
          borderRadius: 6,
          barPercentage: 0.55,
          hoverBorderWidth: 3,
          hoverBorderColor: ['#fff', '#fff']
        }]
      };

      if (chartInstances[cfg.id]) {
        chartInstances[cfg.id].destroy();
      }

      chartInstances[cfg.id] = new Chart(ctx, {
        type: 'bar',
        data: chartData,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 400
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(5, 11, 20, 0.95)',
              titleFont: { family: 'Inter', size: 12, weight: 'bold' },
              bodyFont: { family: 'JetBrains Mono', size: 12 },
              borderColor: 'rgba(255, 255, 255, 0.1)',
              borderWidth: 1,
              padding: 10,
              callbacks: {
                label: function(context) {
                  return ` ${context.dataset.label}: ${context.raw.toLocaleString()}`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { 
                color: '#90a4ae', 
                font: { family: 'Inter', size: 10, weight: 'bold' } 
              }
            },
            y: {
              grid: { color: 'rgba(255, 255, 255, 0.04)' },
              ticks: { 
                color: '#546e7a', 
                font: { family: 'JetBrains Mono', size: 9 } 
              }
            }
          }
        }
      });
    });
  } catch (err) {
    showOnScreenError(err);
  }
}

// Generate the Dynamic Report
function generateAIReport(data) {
  try {
    const now = new Date();
    document.getElementById('report-date').textContent = now.toLocaleDateString('ko-KR') + ' ' + now.toLocaleTimeString('ko-KR', {hour12: false});
    
    const optimalRouteBadge = document.getElementById('optimal-route-badge');
    if (data.savedCost > 0) {
      optimalRouteBadge.textContent = "북극항로 우수";
      optimalRouteBadge.className = "badge bg-blue";
    } else {
      optimalRouteBadge.textContent = "남방항로 우수";
      optimalRouteBadge.className = "badge bg-red";
    }

    let reportText = `[종합 해양 분석 결과]\n`;
    reportText += `본 시뮬레이션은 출발항(${data.depName})에서 도착항(${data.arrName})까지의 항로 비교 데이터 분석 플랫폼 보고서입니다.\n\n`;
    
    reportText += `북극항로를 이용할 경우 기존 남방항로(Suez 경유) 대비 약 **${data.savedDist.toLocaleString()} km**의 항해거리를 단축할 수 있습니다. `;
    reportText += `이로 인해 운항시간은 **${data.savedTime.toFixed(1)}일** 감소하며, 연료비는 약 **$${Math.round(data.savedCost).toLocaleString()}** 절감됩니다. `;
    reportText += `또한 CO₂ 배출량도 **${Math.round(data.savedCo2).toLocaleString()}톤** 감소하여 경제성과 친환경성 측면에서 우수한 결과를 보입니다.\n\n`;

    const pineTrees = Math.round(data.savedCo2 * 150);
    if (data.savedCo2 > 0) {
      reportText += `🌱 **친환경성 환경 기여 효과:**\n감축한 이산화탄소(${Math.round(data.savedCo2).toLocaleString()} 톤)는 약 **${pineTrees.toLocaleString()} 그루**의 소나무를 심는 효과와 동일하며, 강화되는 해양 탄소 중립 규제(EEXI/CII) 대응에 큰 전략적 이점을 제공합니다.\n\n`;
    }

    reportText += `❄️ **북극항로 기후 변수 분석 (해빙률: ${data.iceMelting}%):**\n`;
    if (data.iceMelting < 30) {
      reportText += `위험 지표: **매우 높음**. 북극해 해빙 정도가 낮아 일반 선박의 독자 통행이 불가합니다. 극지방 운항 특성상 러시아의 원자력 쇄빙선(Icebreaker) 에스코트 비용(+$${data.extraIcebreakerFee.toLocaleString()})이 강제 적용되었습니다. 또한 결빙으로 인해 평균 선박 운항 속도가 약 **35% 감속**되어 전체 시간 단축 효과가 줄어들고 오히려 연료 소비가 가중될 수 있어, 경제성 실익이 부족하며 여름 시즌 일부 기간에만 운항이 제한됩니다.`;
    } else if (data.iceMelting < 60) {
      reportText += `위험 지표: **보통**. 북극 해빙이 일부 진행되어 운항 가능성이 소폭 상승했습니다. 그러나 아직 유빙 및 결빙 해역이 존재하므로 아이스클래스(Ice-class) 특수 보강 선박 운항과 일부 구간 쇄빙 지원(+$${data.extraIcebreakerFee.toLocaleString()})이 안전을 위해 요구됩니다. 선박 속도는 **15% 감속 패널티**가 적용되며 연간 3~4개월 이내의 운항 윈도우가 예상됩니다.`;
    } else if (data.iceMelting < 85) {
      reportText += `위험 지표: **낮음**. 북극 해빙률이 상당하여 자력 운항이 가능한 해역이 확대되었습니다. 쇄빙선 에스코트 없이 운항할 수 있는 일수가 크게 늘어났으며(연간 5~6개월), 선박의 감속 우려가 최소화되어 거리 단축에 따른 이점을 안정적으로 가져갈 수 있는 상태입니다.`;
    } else {
      reportText += `위험 지표: **극히 낮음 (최적)**. 지구 온난화 영향으로 북극 해빙이 거의 완벽하게 이루어졌습니다. 추가적인 쇄빙 운항비 부담이 전혀 발생하지 않으며, 선박이 최대 속도로 안전하게 대권항로를 돌파할 수 있습니다. 1년 내내 또는 초장기 개방 운항이 가능해져 남방항로 대비 **경제적·물류적 극대화 효과**가 실현됩니다.`;
    }

    reportText += `\n\n⚓ **최종 제언:**\n`;
    if (data.savedCost > 0) {
      reportText += `현재 세팅된 항해 파라미터와 기후 조건 하에서는 **북극항로(NSR)가 남방항로 대비 높은 비용 절감 및 선박 가동률 극대화를 제공**합니다. 다만 결빙기 운항 여건과 선체 보강 비용을 상쇄할 수 있는 연간 고정 화물 계약 물량 확보가 선행되어야 합니다.`;
    } else {
      reportText += `현재 기후 환경 조건(쇄빙 지원금 부담 및 빙하 속도 패널티) 하에서는 **안정적인 남방항로(Suez)의 정시성 및 저위험 통행이 경제적으로 더 적합**할 수 있습니다. 향후 지구온난화 가속화로 북극 해빙률이 60% 이상으로 올라갈 시 전환하는 의사결정이 요망됩니다.`;
    }

    document.getElementById('ai-report-text').innerHTML = formatReportMarkdown(reportText);
  } catch (err) {
    showOnScreenError(err);
  }
}

// Convert mock-markdown inside the report text to styled HTML elements
function formatReportMarkdown(text) {
  try {
    let html = text.replace(/\n/g, '<br>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="highlight-text">$1</strong>');
    return html;
  } catch (e) {
    return text;
  }
}
