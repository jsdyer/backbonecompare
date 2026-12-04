import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compare, familyCounts, familyGroups, fromCapture } from '../web/model.mjs';

const base = 'https://coolcode.ca/backbonecompare/records/';
const pairs = [
  { path: 'telus-vs-bell/', numbers: [852, 577], label: 'TELUS and Bell' },
  { path: 'videotron-vs-cogeco/', numbers: [5769, 7992], label: 'Vidéotron and Cogeco', outage: '/outagescope/videotron/' },
  { path: 'northwestel-networks/', numbers: [6058, 22573], label: 'Northwestel AS6058 and AS22573', outage: '/outagescope/northwestel/' },
  { path: 'northwestel-vs-telus/', numbers: [22573, 852], label: 'Northwestel and TELUS', outage: '/outagescope/northwestel/' },
  { path: 'sasktel-vs-shaw/', numbers: [803, 6327], label: 'SaskTel and Shaw', outage: '/outagescope/sasktel/' },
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
  const display = net => escape(net.directory.name || snapshot.config.registered_names?.[net.asn] || 'Network') + ' · AS' + net.asn;
  const result = compare(a, b);
  const heading = `${pair.label} BGP and peering comparison`;
  const description = `Compare observed BGP neighbours, exchanges and facilities for AS${a.asn} and AS${b.asn} in dated public records.`;
  const rows = Object.entries({
    bgp: 'BGP neighbours',
    exchanges: 'Internet exchanges',
    facilities: 'Facilities',
  }).map(([key, label]) => {
    const value = result[key];
    const missingA = key !== 'bgp' && !a.directory.listed;
    const missingB = key !== 'bgp' && !b.directory.listed;
    return `<tr><th scope="row">${label}</th><td>${missingA ? 'No network listing' : value.countA}</td><td>${missingB ? 'No network listing' : value.countB}</td><td>${missingA || missingB ? 'Unknown' : value.shared.length}</td></tr>`;
  }).join('');
  const familyRows = [['bgp','BGP neighbours'],['exchanges','Exchange listings']].map(([kind, label]) => {
    const unlisted = [a,b].filter(net=>!net.directory.listed);
    if (kind==='exchanges' && unlisted.length) {
      return '<tr><th scope="row">Exchange listings</th><td colspan="4">PeeringDB returned no network listing for ' +
        unlisted.map(net=>'AS'+net.asn).join(', ') + '.</td></tr>';
    }
    const counts = familyCounts(result[kind]);
    const cells = Object.keys(familyGroups).map(group => {
      const total = counts[group];
      if (!total) return '<td>0</td>';
      const url = '../../?' + new URLSearchParams({a:a.asn,b:b.asn,kind,match:group}).toString() + '#results-heading';
      return '<td><a href="' + escape(url) + '" aria-label="' + escape(label + ', ' + familyGroups[group] + ', ' + total + (total===1 ? ' record' : ' records')) + '">' + total + '</a></td>';
    }).join('');
    return '<tr><th scope="row">' + label + '</th>' + cells + '</tr>';
  }).join('');
  const dates = [a, b].map(network => {
    const observed = network.bgp.observed_at;
    const observation = observed ? `<time datetime="${escape(observed)}">${escape(observed.slice(0, 10))} UTC</time>` : 'date unavailable';
    const checked = network.directory.checked_at;
    const name = network.directory.name || snapshot.config.registered_names?.[network.asn] || 'No name in captured directory';
    const directory = network.directory.listed
      ? `<a href="https://www.peeringdb.com/net/${network.directory.net_id}">PeeringDB listing</a>`
      : 'PeeringDB returned no listing';
    return `<li><strong>${escape(name)} · AS${network.asn}</strong> — RIS observation ${observation}.
      ${directory} (<time datetime="${escape(checked)}">${escape(checked.slice(0, 10))} UTC</time> check).</li>`;
  }).join('');
  const northwestel = pair.numbers.some(n=>n===6058 || n===22573)
    ? '<p>ARIN registers <a href="https://rdap.arin.net/registry/autnum/6058">AS6058</a> and <a href="https://rdap.arin.net/registry/autnum/22573">AS22573</a> to Northwestel Inc. Their observations and directory records are separate.' +
      (pair.path === 'northwestel-networks/' ? '' : ' <a href="../northwestel-networks/">Compare the two Northwestel network numbers</a>.') + '</p>' : '';
  const body = `
    <section class="setup" aria-labelledby="counts">
      <h2 id="counts">Shared evidence in this capture</h2>
      <p>${display(a)} and ${display(b)} had <strong>${result.bgp.shared.length} observed BGP neighbours in common</strong> in the captured RIS data.</p>
      <div class="evidence-table" tabindex="0" role="region" aria-labelledby="counts"><table>
        <thead><tr><th scope="col">Evidence</th><th scope="col">${display(a)}</th><th scope="col">${display(b)}</th><th scope="col">Shared</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <ul>${dates}</ul>${northwestel}
      <p>The BGP counts combine IPv4 and IPv6 observations, exclude RIPE’s uncertain observations, and count each neighbour ASN once. Exchange and facility totals count unique directory identifiers.</p>
      <p><a href="../../?a=${a.asn}&amp;b=${b.asn}">Open this pair in Backbone Compare</a> · <a href="../">See more network comparisons</a></p>
    </section>
    <section class="setup"><h2>Shared IPv4 and IPv6 evidence</h2>
      <p>Each shared identifier appears once. For BGP neighbours, both networks need positive observations for a family. For exchanges, both need a listed address of that family. A shared exchange can contain several LANs.</p>
      <div class="evidence-table"><table><caption>Address families evidenced on both ASNs</caption>
      <thead><tr><th scope="col">Evidence</th>${Object.values(familyGroups).map(label=>'<th scope="col">'+escape(label)+'</th>').join('')}</tr></thead>
      <tbody>${familyRows}</tbody></table></div>
      <p>“No common family shown” includes missing indicators and IDs for which the two networks show different address families. A zero describes this capture only.</p></section>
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
    + ['https://coolcode.ca/backbonecompare/', ...urls].map(url => `  <url><loc>${url}</loc></url>`).join('\n') + '\n</urlset>\n');
}
