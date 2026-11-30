import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compare, fromCapture } from '../web/model.mjs';

const base = 'https://coolcode.ca/backbonecompare/records/';
const pairs = [
  { path: 'telus-vs-bell/', numbers: [852, 577], label: 'TELUS and Bell' },
  { path: 'eastlink-vs-bell-aliant/', numbers: [11260, 855], label: 'Eastlink and Bell Aliant', outage: '/outagescope/eastlink/' },
];
const escape = value => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function writePage(output, path, heading, description, body) {
  const directory = join(output, 'records', path);
  mkdirSync(directory, { recursive: true });
  const root = path ? '../../' : '../';
  writeFileSync(join(directory, 'index.html'), `<!doctype html>
<html lang="en-CA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(heading)} · CoolCode</title>
  <meta name="description" content="${escape(description)}">
  <link rel="canonical" href="${base + path}">
  <link rel="stylesheet" href="${root}style.css">
</head>
<body>
  <header><a href="https://coolcode.ca/">CoolCode</a><a href="${root}">Backbone Compare</a></header>
  <main id="main">
    <div class="hero"><div><h1>${escape(heading)}</h1><p class="intro">${escape(description)}</p></div></div>
    ${body}
  </main>
</body>
</html>
`);
  return base + path;
}

function areas(rows) {
  if (!rows.length) return '<p>No shared listing in this capture.</p>';
  return '<ul>' + rows.map(({ a }) =>
    `<li>${escape(a.name)}${a.city ? ' · ' + escape(a.city) : ''}</li>`
  ).join('') + '</ul>';
}

function comparison(pair, snapshot) {
  const [a, b] = pair.numbers.map(number => fromCapture(snapshot.networks[number]));
  const result = compare(a, b);
  const heading = `${pair.label} BGP and peering comparison`;
  const description = `Compare observed BGP neighbours, exchanges and facilities for AS${a.asn} and AS${b.asn} in dated public records.`;
  const rows = Object.entries({
    bgp: 'BGP neighbours',
    exchanges: 'Internet exchanges',
    facilities: 'Facilities',
  }).map(([key, label]) => {
    const value = result[key];
    return `<tr><th scope="row">${label}</th><td>${value.countA}</td><td>${value.countB}</td><td>${value.shared.length}</td></tr>`;
  }).join('');
  const dates = [a, b].map(network => {
    const observed = network.bgp.observed_at;
    const observation = observed ? `<time datetime="${escape(observed)}">${escape(observed.slice(0, 10))} UTC</time>` : 'date unavailable';
    const checked = network.directory.checked_at;
    const name = network.directory.name || 'No name in captured directory';
    const directory = network.directory.listed
      ? `<a href="https://www.peeringdb.com/net/${network.directory.net_id}">PeeringDB listing</a>`
      : 'PeeringDB returned no listing';
    return `<li><strong>AS${network.asn} · ${escape(name)}</strong> — RIS observation ${observation}.
      ${directory} (<time datetime="${escape(checked)}">${escape(checked.slice(0, 10))} UTC</time> check).</li>`;
  }).join('');
  const body = `
    <section class="setup" aria-labelledby="counts">
      <h2 id="counts">Shared evidence in this capture</h2>
      <p>AS${a.asn} and AS${b.asn} had <strong>${result.bgp.shared.length} observed BGP neighbours in common</strong> in the captured RIS data.</p>
      <div class="evidence-table" tabindex="0" role="region" aria-labelledby="counts"><table>
        <thead><tr><th scope="col">Evidence</th><th scope="col">AS${a.asn}</th><th scope="col">AS${b.asn}</th><th scope="col">Shared</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <ul>${dates}</ul>
      <p>The BGP counts combine IPv4 and IPv6 observations, exclude RIPE’s uncertain observations, and count each neighbour ASN once. Exchange and facility totals count unique directory identifiers.</p>
      <p><a href="../../?a=${a.asn}&amp;b=${b.asn}">Open this pair in Backbone Compare</a> · <a href="../">See more network comparisons</a></p>
    </section>
    <section class="setup"><h2>Shared PeeringDB exchange listings</h2>${areas(result.exchanges.shared)}
      <h2>Shared PeeringDB facility listings</h2>${areas(result.facilities.shared)}</section>
    <section class="setup"><h2>Check your provider’s route details</h2>
      <p>These figures cover two ASNs and a set of public observations. A provider may use several ASNs. Shared listings and observed BGP adjacencies cannot establish an active connection, a commercial relationship or a shared last-mile route.</p>
      <p><a href="https://stat.ripe.net/docs/data-api/api-endpoints/asn-neighbours.html">RIPEstat ASN Neighbours methodology</a> · <a href="../../data/networks.json">Download the comparison data (JSON)</a></p>
      <p><a href="${pair.outage ?? '/outagescope/'}">Check separate dated outage signals</a> · <a href="/topics/internet-and-isp/">Explore Canadian ISP checks</a></p>
    </section>`;
  return { heading, description, body };
}

const output = process.argv[2];
const snapshot = JSON.parse(readFileSync(join(output, 'data/networks.json'), 'utf-8'));
const examples = pairs.filter(pair => pair.numbers.every(number => snapshot.networks[number])).map(pair => ({
  ...pair, ...comparison(pair, snapshot),
}));
const description = 'Compare captured Canadian ISP ASNs using dated RIPE RIS BGP observations and PeeringDB listings.';
const list = examples.map(({ path, heading }) => `<li><a href="${path}">${escape(heading)}</a></li>`).join('');
const urls = [writePage(output, '', 'Canadian ISP network comparisons', description,
  `<section class="setup"><h2>Choose a network pair</h2><ul>${list}</ul><p><a href="../">Compare other ASNs and providers in Backbone Compare</a>.</p></section>`)];
for (const example of examples) {
  urls.push(writePage(output, example.path, example.heading, example.description, example.body));
}
if (examples.length) {
  writeFileSync(join(output, 'sitemap.xml'),
    '<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map(url => `  <url><loc>${url}</loc></url>`).join('\n') + '\n</urlset>\n');
}
