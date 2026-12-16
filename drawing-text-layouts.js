// Text cells measured in board millimetres from the registered drawing crops.
// A cell is [left, top, width, height, character count, horizontal pitch].
const place = (ja, roman) => ({ ja: [ja], roman: [roman] });
const label = (...ja) => ({ ja });
const metric = (number, unit) => ({ ja: [number, unit], split: "metric" });
const panels = {
  "text-left": place([250, 120, 300, 300, 2, 500], [250, 480, 800, 150]),
};
const namedRoad = y => ({
  "text-first": place([355, 105, 300, 300, 3, 360], [355, 465, 1020, 150]),
  "text-second": place([1625, 105, 300, 300, 3, 360], [1625, 465, 1020, 150]),
  "text-left": place([145, y, 300, 300, 3, 360], [145, y + 360, 1020, 150]),
  "text-right": place([1835, y, 300, 300, 3, 360], [1835, y + 360, 1020, 150]),
});
const bridgeOrPass = {
  "text-main": place([100, 100, 300, 300, 3, 600], [100, 460, 1500, 150]),
  "name-sub-first": label([100, 850, 250, 250]),
  "name-sub-second": label([400, 850, 250, 250]),
  "distance-value": label([820, 800, 170, 300, 3]),
  "distance-unit": label([1360, 950, 240, 150]),
};
function distanceRows(wide, upper, lower) {
  const row = top => {
    const x = wide ? 730 : 700, pitch = wide ? 360 : 390;
    return [
      place([x, top, 300, 300, wide ? 3 : 2, pitch], [x, top + (wide && top === 105 ? 350 : 360), wide ? 1020 : 690, 150]),
      metric(wide ? [1915, top, 170, 300, 3] : [1480, top, 172, 300, 2],
        [wide ? 2455 : 1855, top + 150, 240, 150]),
    ];
  };
  const [first, firstDistance] = row(upper), [second, secondDistance] = row(lower);
  return { "text-north": first, "text-first": first, "text-south": second, "text-second": second,
    "distance-north": firstDistance, "distance-first": firstDistance,
    "distance-south": secondDistance, "distance-second": secondDistance };
}

export const drawingTextLayouts = {
  "106-a-layout": distanceRows(false, 115, 775),
  "106-a-b28-layout": distanceRows(true, 105, 760),
  // B-31 (16-107). Each Roman line has its own 690 × 150 mm box.
  "106-a-b31-layout": Object.fromEntries(["north", "middle", "south"].flatMap((name, index) => {
    const top = 105 + index * 640;
    return [
      [`text-${name}`, { ja: [[700, top, 300, 300], [1090, top, 300, 300]],
        roman: [[700, top + 360, 690, 150]], split: "cells", fitRoman: true }],
      [`distance-${index + 1}`, metric([1480, top, 172.5, 300, 2], [1855, top + 150, 240, 150])],
    ];
  })),
  "114-b-layout": { "text-landmark": place([295, 43, 100, 100, 5, 120], [295, 163, 580, 50]) },
  "119-a-layout": { "text-street-name": place([122, 38, 100, 100, 4, 129], [122, 148, 488, 50]) },
  "119-b-layout": { "text-street-name": place([155, 38, 100, 100, 4, 129], [155, 147, 487, 50]) },
  "119-c-layout": {
    "text-street-name": { ja: [[50, 153, 100, 100], [50, 283, 100, 100], [50, 413, 100, 100], [50, 543, 100, 100]],
      split: "vertical" },
  },
  advance: {
    "text-first": place([585, 100, 300, 300, 2, 450], [585, 460, 750, 150]),
    "text-second": place([1585, 105, 300, 300, 3, 360], [1585, 465, 1020, 150]),
    "text-left": place([145, 960, 300, 300, 3, 360], [145, 1320, 1020, 150]),
    distance: label([1850, 2185, 690, 210]),
  },
  junction: {
    "text-first": place([625, 105, 300, 300, 2, 450], [625, 465, 750, 150]),
    "text-second": place([1625, 105, 300, 300, 2, 450], [1625, 465, 750, 140]),
    "text-left": place([200, 963, 300, 300, 2, 450], [200, 1323, 750, 150]),
    "text-right": place([2050, 963, 300, 300, 2, 450], [2050, 1323, 750, 150]),
  },
  "advance-panel": { ...panels, distance: label([320, 1470, 690, 210]) },
  "junction-panel": panels,
  "advance-roadname": { ...namedRoad(1015), distance: label([1155, 2283, 690, 210]) },
  "junction-roadname": namedRoad(983),
  "bridge-b73": bridgeOrPass,
  "pass-b73": bridgeOrPass,
  "tunnel-b74": {
    "tunnel-length": label([252, 850, 250, 250, 2, 300]),
    "distance-length": metric([1270, 800, 170, 300, 3], [1810, 950, 240, 150]),
  },
  "roadside-b76": {
    "roadside-station-title": label([1083, 122, 224, 225], [1360, 123, 224, 225], [1635, 122, 225, 225]),
    "text-roadside-station-place": place([1100, 471, 300, 296, 2, 449], [1100, 821, 749, 151]),
    "roadside-station-distance": metric([2083, 671, 186, 301], [2295, 830, 269, 142]),
  },
  "116-2-layout": { "sign-caption": label([50, 675, 112, 142, 4, 130]) },
  "116-3-layout": { "sign-caption": label([70, 720, 120, 120, 3, 169]) },
  "116-4-layout": { "sign-caption": label([30, 748, 100, 100, 5, 109]) },
  "climbing-b70": {
    "climbing-lane-ja": label([166, 165, 300, 300, 4, 361]),
    "climbing-lane-en": { ja: [[104, 584, 696, 152], [919, 584, 689, 152]], split: "words" },
  },
  "regulation-b72": {
    "regulation-condition": label([162, 201, 200, 200, 5, 244]),
    "regulation-title": label([101, 596, 205, 300, 6, 218]),
    "regulation-start": label([356, 1077, 248, 249]),
    "regulation-end": label([900, 1077, 248, 249]),
  },
  "tunnel-b78": { "tunnel-entry-light": label([159, 344, 286, 301], [559, 350, 284, 300]) },
  "radio-b78": { "radio-label": label([847, 162, 1377, 270]) },
  "tunnel-b79": { "tunnel-exit-label": label([115, 96, 1273, 299]) },
  "chain-a71": { "chain-area-label": label([53, 708, 493, 74]) },
  "chain-b75": { "chain-area-label": label([97, 333, 590, 61]) },
};
