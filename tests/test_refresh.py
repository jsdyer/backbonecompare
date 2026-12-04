import json
from pathlib import Path
import sys
import unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from refresh import ripe,peering,collect,valid_asn,provider_directory

class RefreshTests(unittest.TestCase):
    def test_asn_bounds_and_boolean_rejection(self):
        self.assertTrue(valid_asn(4294967294));self.assertFalse(valid_asn(True));self.assertFalse(valid_asn(0));self.assertFalse(valid_asn(4294967295))
    def test_bgp_source_must_match_resource_and_validate_counts(self):
        body={'status':'ok','data':{'resource':'123456','query_starttime':'2026-11-24T00:00:00','neighbours':[{'asn':852,'type':'left','v4_peers':2,'v6_peers':0}]}}
        self.assertEqual(ripe(body,123456)['data']['neighbours'][0]['asn'],852)
        with self.assertRaises(ValueError):ripe(body,1)
        body['data']['neighbours'][0]['v4_peers']=-1
        with self.assertRaises(ValueError):ripe(body,123456)
    def test_directory_drops_contact_and_unneeded_fields(self):
        body={'data':[{'id':1,'asn':1,'name':'Example','poc_set':[{'email':'private@example.com'}],'notes':'unneeded','netfac_set':[],'netixlan_set':[]}]}
        safe=peering(body,1)
        self.assertNotIn('private',json.dumps(safe));self.assertNotIn('notes',safe['data'][0]);self.assertEqual(peering({'data':[]},1),{'data':[]})
        with self.assertRaises(ValueError):peering({'data':[{'asn':1,'id':1}]},1)
    def test_expand_watchlist_and_abort_failed_source(self):
        config={'asns':[123456,654321],'default_pair':[123456,654321],'max_saved_pairs':20,'request_timeout_seconds':75,'request_interval_seconds':3.1,'peering_api_base':'https://www.peeringdb.com/api'}
        calls=[];waits=[]
        def fetch(url,timeout=75):
            calls.append(url)
            if 'peeringdb' in url:return {'data':[]}
            number=int(url.rsplit('AS',1)[1]);return {'status':'ok','data':{'resource':str(number),'neighbours':[]}}
        result=collect(config,fetcher=fetch,sleep=waits.append,now='2026-11-25T01:00:00Z')
        self.assertEqual(len(result['networks']),2);self.assertEqual(waits,[3.1]);self.assertEqual(len(calls),4)
        def fail(*args,**kwargs):raise OSError('unavailable')
        with self.assertRaises(OSError):collect(config,fetcher=fail)

    def test_provider_directory_bounds_identity_and_contact_filter(self):
        safe=provider_directory({'data':[{'asn':11260,'id':2081,'name':'Eastlink','aka':'Bragg Communications','poc_set':[{'email':'private'}]}]},[11260])
        self.assertEqual(safe[0]['aka'],'Bragg Communications');self.assertNotIn('private',json.dumps(safe))
        with self.assertRaises(ValueError):provider_directory({'data':[{'asn':123,'id':1,'name':'Wrong'}]},[11260])
        with self.assertRaises(ValueError):provider_directory({'data':[]},[11260])

class NameLabelTests(unittest.TestCase):
    def test_display_labels_are_limited_to_existing_rows(self):
        from refresh import extract_names
        text='1 HANDLE - First Company, CA\n2 SECOND Second Name, GB\n3 Unrelated, US\n'
        self.assertEqual(extract_names(text,{1,2}),{'1':'First Company','2':'SECOND Second Name'})
        with self.assertRaises(ValueError):extract_names('<html>error</html>',{1})
    def test_failed_optional_refresh_keeps_original_date(self):
        from refresh import add_labels
        from unittest.mock import patch
        capture={'networks':{'1':{'ripe':{'data':{'neighbours':[{'asn':2}]}}}}}
        with patch('refresh.build_opener',side_effect=OSError('offline')):
            add_labels(capture,{'checked_at':'2026-01-01T00:00:00Z','names':{'2':'A','3':'B'}})
        self.assertEqual(capture['labels'],{'checked_at':'2026-01-01T00:00:00Z','names':{'2':'A'}})
