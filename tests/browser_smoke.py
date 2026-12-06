"""Browser behavior at a project subpath; mocks arbitrary live ASN source responses."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import json
import os
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def main():
    shots=ROOT/'browser-checks';shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT/'dist',Path(temporary)/'backbonecompare')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temporary));threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
                page=browser.new_page(viewport={'width':1360,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                def ripe(route):
                    number=int(route.request.url.rsplit('AS',1)[1]);neighbors=[{'asn':13335,'type':'left','v4_peers':10,'v6_peers':0},{'asn':15169,'type':'right','v4_peers':0,'v6_peers':5}]
                    if number==123456:neighbors.append({'asn':3356,'type':'left','v4_peers':1,'v6_peers':0})
                    route.fulfill(json={'status':'ok','data':{'resource':str(number),'query_starttime':'2026-11-20T00:00:00','neighbours':neighbors}})
                def peering(route):
                    from urllib.parse import urlparse,parse_qs
                    query=parse_qs(urlparse(route.request.url).query)
                    if 'asn__in' not in query:
                        route.fulfill(json={'data':[{'asn':123456,'id':9876,'name':'<img src=x> Remote provider','aka':'Remote alias'}]});return
                    number=int(query['asn__in'][0])
                    if number==654322:
                        route.fulfill(json={'data':[]});return
                    route.fulfill(json={'data':[{'asn':number,'id':number,'name':'<img src=x> Example network','updated':'2026-11-10T00:00:00Z','netixlan_set':[{'ix_id':10,'ixlan_id':10,'name':'Test IX','status':'ok','ipaddr4':'192.0.2.1','ipaddr6':'2001:db8::1','updated':'2026-11-01T00:00:00Z'}],'netfac_set':[{'fac_id':10,'name':'Test facility','city':'Ottawa','country':'CA','status':'ok','updated':'2026-11-01T00:00:00Z'}]}]})
                page.route('https://stat.ripe.net/data/**',ripe);page.route('https://www.peeringdb.com/api/**',peering)
                page.goto(f'http://127.0.0.1:{server.server_port}/backbonecompare/');page.locator('#workspace').wait_for(state='visible')
                assert page.locator('#explore').is_visible()
                assert page.locator('#lenses button').count()==3
                assert page.input_value('#asn-a').startswith('TELUS')
                assert page.input_value('#asn-b').startswith('Bell')
                assert page.locator('.network-card h3').first.inner_text().endswith('TELUS Communications')
                assert not page.locator('#provider-query').is_visible()
                page.fill('#asn-a','Bell')
                page.click('#compare')
                assert page.locator('#provider-query').is_visible()
                assert 'Several networks' in page.inner_text('#status')
                page.locator('#provider-query').fill('Bragg');assert 'Eastlink' in page.locator('#provider-results').inner_text();page.get_by_role('button',name='Use Eastlink AS11260 as A',exact=True).click();assert page.locator('#asn-a').input_value()=='Eastlink · AS11260'
                page.fill('#asn-a','Bragg')
                page.locator('#compare').click();page.wait_for_function("document.getElementById('network-cards').textContent.includes('AS11260')")
                page.click('#directory summary');page.locator('#provider-query').fill('Remote');page.locator('#provider-search').click();page.wait_for_function("!document.getElementById('provider-search').disabled");assert 'Remote provider' in page.locator('#provider-results').inner_text();assert page.locator('img').count()==0
                page.get_by_role('button',name='Use <img src=x> Remote provider AS123456 as A',exact=True).click();assert page.locator('#asn-a').input_value().endswith('AS123456')
                page.locator('#asn-a').fill('AS123456');page.locator('#asn-b').fill('654321');page.locator('#compare').click();page.wait_for_function("document.getElementById('network-cards').textContent.includes('AS123456')")
                assert page.locator('img').count()==0;assert 'AS13335' in page.locator('#evidence-list').inner_text();assert 'AS15169' in page.locator('#evidence-list').inner_text()
                page.locator('[data-lens=facilities]').click()
                page.fill('#find-record','ottawa')
                page.locator('.wire').press('Enter')
                assert 'Test facility' in page.inner_text('#inspector')
                assert 'ottawa' not in page.locator('#diagram-link').get_attribute('href')
                page.locator('[data-lens=bgp]').click()
                page.locator('[data-scope=left]').click()
                assert 'AS3356' in page.inner_text('#wires') and 'AS15169' not in page.inner_text('#wires')
                page.locator('[data-scope=shared]').click()
                page.locator('.wire[data-id="15169"]').click()
                assert 'record=15169' in page.locator('#diagram-link').get_attribute('href')
                assert 'IPv6' in page.inner_text('#inspector')
                page.locator('[data-lens=exchanges]').click()
                assert 'Test IX' in page.inner_text('#wires')
                assert page.locator('#explore img').count()==0
                overlaps=page.locator('[data-evidence=bgp]')
                assert '66.7% shared across 3 distinct IDs' in overlaps.inner_text()
                left=overlaps.locator('.overlap-fill.left').bounding_box()['width']
                shared=overlaps.locator('.overlap-fill.shared').bounding_box()['width']
                assert abs(shared - 2*left)<1
                page.get_by_role('button',name='BGP neighbours, A only: 1 record',exact=True).press('Enter')
                assert page.locator('#relationship').input_value()=='left'
                assert '#results-heading' in page.locator('#view-link').get_attribute('href')
                assert 'AS3356' in page.inner_text('#evidence-list') and 'AS15169' not in page.inner_text('#evidence-list')
                page.get_by_role('button',name='BGP neighbours, Shared: 2 records',exact=True).click()
                page.fill('#filter','cloudflare')
                assert 'Cloudflare' in page.inner_text('#evidence-list')
                page.fill('#filter','')
                page.get_by_role('button',name='BGP neighbours, IPv4 only: 1 record').click()
                assert page.locator('#family-match').input_value()=='v4Only'
                assert 'AS13335' in page.locator('#evidence-list').inner_text() and 'AS15169' not in page.locator('#evidence-list').inner_text()
                linked=page.locator('#view-link').get_attribute('href')
                assert 'match=v4Only' in linked and '123456' in linked
                other=browser.new_page()
                other.goto(linked)
                other.get_by_text('This link includes a network outside the published capture.',exact=False).wait_for()
                assert other.locator('#asn-a').input_value().endswith('AS123456') and other.locator('#family-match').input_value()=='v4Only'
                other.close()
                page.locator('#family').select_option('v6');assert 'AS13335' not in page.locator('#evidence-list').inner_text();assert 'AS15169' in page.locator('#evidence-list').inner_text()
                assert '100% shared across 1 distinct ID' in overlaps.inner_text()
                assert overlaps.get_by_role('button',name='BGP neighbours, A only: 0 records').is_disabled()
                assert page.locator('[data-evidence=facilities]').get_by_role('button',name='Facilities, Shared: 1 record').is_enabled()
                page.locator('#tab-exchanges').click();assert 'Test IX' in page.locator('#evidence-list').inner_text()
                page.locator('#pair-label').fill('My backup comparison');page.locator('#notes').fill('Ask about shared ducts');page.locator('#save').click();page.locator('#notes').fill('changed');page.get_by_role('button',name='My backup comparison',exact=True).click();assert page.locator('#notes').input_value()=='Ask about shared ducts'
                with page.expect_download() as download:page.locator('#export').click()
                value=json.loads(Path(download.value.path()).read_text());assert value['networks'][0]['asn']==123456;assert value['networks'][0]['bgp']['observed_at']=='2026-11-20T00:00:00Z'
                page.route('https://www.peeringdb.com/api/**',lambda route:route.fulfill(status=503,json={'error':'unavailable'}))
                page.click('#directory summary');page.locator('#provider-query').fill('Missing');page.locator('#provider-search').click();page.wait_for_function("!document.getElementById('provider-search').disabled");assert 'Search incomplete' in page.locator('#provider-status').inner_text()
                page.locator('#refresh').click();page.wait_for_function("!document.getElementById('refresh').disabled");assert 'previous evidence retained' in page.locator('#network-cards').inner_text();assert 'Test IX' in page.locator('#evidence-list').inner_text()
                page.screenshot(path=str(shots/'desktop.png'),full_page=True);page.set_viewport_size({'width':390,'height':844});assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth');page.screenshot(path=str(shots/'mobile.png'),full_page=True)
                page.unroute('https://www.peeringdb.com/api/**');page.route('https://www.peeringdb.com/api/**',peering)
                page.locator('#asn-a').fill('654322');page.locator('#compare').click()
                page.locator('[data-evidence=exchanges]').get_by_text('PeeringDB returned no network listing for AS654322.').wait_for()
                assert page.locator('[data-evidence=exchanges]').get_by_role('button').count()==0
                assert 'Cannot compare' in page.inner_text('#diagram-summary')
                assert page.locator('.wire').count()==0
                page.set_viewport_size({'width':320,'height':800})
                page.locator('[data-lens=bgp]').click()
                page.locator('.wire').first.click()
                assert page.evaluate('document.activeElement.id')=='inspector'
                page.locator('.back-to-lines').click()
                assert page.evaluate('document.activeElement.matches(".wire")')
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                assert not errors,errors;browser.close()
            print('Browser checks passed: arbitrary pair, safe text, IPv6 filter, saved evidence, export, partial-source failure and mobile layout')
        finally:server.shutdown()
if __name__=='__main__':main()
