/**
 * The Google Ads script the owner pastes once into Google Ads → Tools →
 * Bulk actions → Scripts, scheduled hourly. It reads the account's cost per
 * day (last 7 days, today included) and POSTs it to /api/ad-spend/sync.
 * Then it uploads paid orders from Google ad clicks to the "Website purchase
 * (orders)" conversion (owner, 28 Nov 2026), read from /api/ad-spend/purchases.
 * Shown with the key filled in, only in Admin → Ads (signed in).
 */
export function googleAdsScript(siteUrl: string, key: string, days = 7): string {
  return `/**
 * Yours3D: sends Google Ads cost per day to ${siteUrl}/admin/ads (Ad spend),
 * and uploads paid website orders from Google ad clicks as purchases.
 * Runs inside your Google Ads account. Schedule: Hourly.
 * Keep this private: the KEY lets it write ad spend on your website.
 */
var ENDPOINT = ${JSON.stringify(`${siteUrl}/api/ad-spend/sync`)};
var PURCHASES = ${JSON.stringify(`${siteUrl}/api/ad-spend/purchases`)};
var KEY = ${JSON.stringify(key)};
var DAYS = ${days};

function main() {
  var tz = AdsApp.currentAccount().getTimeZone();
  var fmt = function (d) { return Utilities.formatDate(d, tz, 'yyyy-MM-dd'); };
  var now = new Date();
  var cost = {};
  for (var i = DAYS - 1; i >= 0; i--) cost[fmt(new Date(now.getTime() - i * 86400000))] = 0;
  var days = Object.keys(cost).sort();
  var rows = AdsApp.search(
    "SELECT segments.date, metrics.cost_micros FROM customer WHERE segments.date BETWEEN '" + days[0] + "' AND '" + days[days.length - 1] + "'"
  );
  while (rows.hasNext()) {
    var r = rows.next();
    cost[r.segments.date] = (cost[r.segments.date] || 0) + Number(r.metrics.costMicros) / 1e6;
  }
  var body = {
    via: 'Google Ads script',
    rows: days.map(function (day) { return { channel: 'Google', day: day, amountInr: Math.round(cost[day] * 100) / 100 }; })
  };
  var res = UrlFetchApp.fetch(ENDPOINT, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + KEY },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  Logger.log(days.map(function (d) { return d + ': Rs ' + cost[d].toFixed(2); }).join('\\n'));
  Logger.log('Website answered ' + res.getResponseCode() + ' ' + res.getContentText());
  if (res.getResponseCode() !== 200) throw new Error('The website did not accept the numbers (' + res.getResponseCode() + ').');
  // Purchases once a day (9 am) and whenever you press Preview; the spend above stays hourly.
  if (AdsApp.getExecutionInfo().isPreview() || Utilities.formatDate(now, tz, 'H') === '9') uploadPurchases();
  else Logger.log('Purchases: next upload at 9 am');
}

// Paid orders from Google ad clicks → the "Website purchase (orders)" conversion.
// Google ignores a sale it already has (same click, time and order id).
function uploadPurchases() {
  var res = UrlFetchApp.fetch(PURCHASES, { method: 'get', headers: { Authorization: 'Bearer ' + KEY }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Could not read purchases from the website (' + res.getResponseCode() + ').');
  var data = JSON.parse(res.getContentText());
  var rows = data.rows || [];
  if (!rows.length) { Logger.log('Purchases: none to upload'); return; }
  var upload = AdsApp.bulkUploads().newCsvUpload(
    ['Google Click ID', 'Conversion Name', 'Conversion Time', 'Conversion Value', 'Conversion Currency', 'Order ID'],
    { moneyInMicros: false }
  );
  upload.forOfflineConversions();
  upload.setFileName('Yours3D website purchases');
  rows.forEach(function (r) {
    upload.append({
      'Google Click ID': r.gclid,
      'Conversion Name': data.conversionName,
      'Conversion Time': r.time,
      'Conversion Value': r.value,
      'Conversion Currency': 'INR',
      'Order ID': r.orderId
    });
  });
  upload.apply();
  Logger.log('Purchases: uploaded ' + rows.length + ' (' + rows.map(function (r) { return '#' + r.orderId + ' Rs ' + r.value; }).join(', ') + ')');
}
`;
}
