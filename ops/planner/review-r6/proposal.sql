-- A fresh, disposable experimental schema proposal, not a hosted migration.
CREATE TABLE IF NOT EXISTS lab_views(session_hash TEXT PRIMARY KEY,case_id TEXT NOT NULL,nonce TEXT NOT NULL,connection_id TEXT NOT NULL,case_rev INTEGER NOT NULL,trace_rev INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS lab_consent(ticket TEXT PRIMARY KEY,session_hash TEXT NOT NULL,account_id TEXT NOT NULL,case_id TEXT NOT NULL,nonce TEXT NOT NULL,grant_id TEXT NOT NULL,connection_id TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('draft','original','json','js')),digest TEXT NOT NULL,file_id TEXT NOT NULL,case_rev INTEGER NOT NULL,trace_rev INTEGER NOT NULL,expires INTEGER NOT NULL,withdrawn INTEGER,renewed_from TEXT CHECK(renewed_from IS NULL OR length(renewed_from)=64));
CREATE INDEX IF NOT EXISTS lab_case ON lab_consent(case_id,action);
CREATE INDEX IF NOT EXISTS lab_history ON lab_consent(account_id,case_id,connection_id,expires);
CREATE TABLE IF NOT EXISTS lab_receipts(ticket TEXT PRIMARY KEY NOT NULL REFERENCES lab_consent(ticket),case_id TEXT NOT NULL,trace_seq INTEGER,report_id TEXT,output TEXT,committed INTEGER NOT NULL,UNIQUE(case_id,trace_seq),UNIQUE(case_id,report_id),CHECK((trace_seq IS NULL AND output IS NULL) OR (trace_seq IS NOT NULL AND output IS NOT NULL AND length(output)<=700 AND json_valid(output))));
CREATE TABLE IF NOT EXISTS lab_dispatch(ticket TEXT PRIMARY KEY REFERENCES lab_receipts(ticket),started INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS lab_window ON lab_consent(case_id,expires);
CREATE INDEX IF NOT EXISTS lab_gc ON lab_consent(expires);
