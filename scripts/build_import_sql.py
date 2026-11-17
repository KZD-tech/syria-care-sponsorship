#!/usr/bin/env python3
"""Build SQL import files from the MASTERLIST and REPORT CSV exports.

Usage:  python3 scripts/build_import_sql.py MASTERLIST.csv REPORT.csv [outdir]

Output goes to private-data/import/ by default (git-ignored). Real records must
never be committed. Run supabase/migrations/0001_core_schema.sql first, then run
the generated files 01, 02, 03 in order in the Supabase SQL Editor (they are
idempotent: re-running skips rows that already exist).
"""
import csv, os, re, sys
from collections import Counter

MONTHS = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER']
STATUSES = {'ACTIVE', 'TABUNG YATIM', 'AC/NO'}
warn = Counter()


def q(v):
    """SQL literal (NULL for empty)."""
    v = (v or '').strip()
    return 'NULL' if v == '' else "'" + v.replace("'", "''") + "'"


def clean(v):
    return re.sub(r'\s+', ' ', (v or '').strip())


def key(name):
    return clean(name).upper()


def parse_masterlist(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rows = list(csv.reader(f))
    head, data = rows[0], rows[1:]
    month_cols = list(range(23, 59))  # JAN 2025 .. DEC 2027
    assert len(head) == 59 and len(month_cols) == 36, 'unexpected MASTERLIST layout'
    orphans, sponsors, payments = [], {}, []
    for r in data:
        code = clean(r[0])
        if not code:
            warn['skipped empty rows'] += 1
            continue
        status = clean(r[4]).upper()
        if status and status not in STATUSES:
            warn[f'unknown status {status!r}'] += 1
            status = ''
        gender = clean(r[7]).upper()
        gender = gender if gender in ('MALE', 'FEMALE') else ''
        yob = clean(r[8])
        yob = yob if yob.isdigit() else ''
        end_month = MONTHS.index(clean(r[21]).upper()) + 1 if clean(r[21]).upper() in MONTHS else None
        end_year = clean(r[22]) if clean(r[22]).isdigit() else ''
        s_name = clean(r[13])
        if s_name:
            s = sponsors.setdefault(key(s_name), {'name': s_name, 'phone': '', 'email': '', 'address': '', 'note': ''})
            phone, email, addr = clean(r[14]), clean(r[15]), clean(r[16])
            if phone and not s['phone']: s['phone'] = phone
            elif phone and s['phone'] != phone: warn['sponsor phone differs between rows (first kept)'] += 1
            if email:
                if '@' in email and not s['email']: s['email'] = email
                elif '@' not in email and not s['note']: s['note'] = email
            if addr and not s['address']: s['address'] = addr
        orphans.append(dict(code=code, name=clean(r[1]), arabic=clean(r[2]), photo=clean(r[3]), status=status,
                            ngo=clean(r[5]), sc=clean(r[6]), gender=gender, yob=yob, father=clean(r[10]),
                            mother=clean(r[11]), loc=clean(r[12]), sponsor=key(s_name) if s_name else '',
                            ptype=clean(r[17]), pmode=clean(r[18]), tosend=clean(r[19]), notes=clean(r[20]),
                            end_month=end_month, end_year=end_year))
        for i, col in enumerate(month_cols):
            v = clean(r[col])
            if v == '': continue
            if not re.fullmatch(r'\d+(\.\d+)?', v):
                warn[f'non-numeric payment cell {v!r} ignored'] += 1
                continue
            payments.append((code, f'{2025 + i // 12}-{i % 12 + 1:02d}-01', v))
    codes = Counter(o['code'] for o in orphans)
    dup = [c for c, n in codes.items() if n > 1]
    if dup: sys.exit(f'Duplicate CODE NO values, fix the CSV first: {dup}')
    return orphans, sponsors, payments


def parse_report(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rows = list(csv.reader(f))
    yearly, monthly = [], []
    for i, r in enumerate(rows):
        c = [x.strip() for x in r]
        if len(c) > 2 and re.fullmatch(r'20\d\d', c[1]) and c[2].isdigit():
            yearly.append((int(c[1]), int(c[2])))
        if len(c) > 13 and re.fullmatch(r'20\d\d', c[1]) and c[2].upper() == 'JANUARI' and i + 1 < len(rows):
            vals = [x.strip() for x in rows[i + 1][2:14]]
            nums = [int(v) if v.isdigit() else None for v in vals]
            while nums and nums[-1] in (0, None): nums.pop()  # drop future placeholder months
            for m, n in enumerate(nums, 1):
                if n is not None: monthly.append((int(c[1]), m, n))
    return yearly, monthly


def chunks(seq, n):
    for i in range(0, len(seq), n): yield seq[i:i + n]


def write(path, text):
    with open(path, 'w', encoding='utf-8') as f: f.write(text)


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    master, report = sys.argv[1], sys.argv[2]
    out = sys.argv[3] if len(sys.argv) > 3 else 'private-data/import'
    os.makedirs(out, exist_ok=True)
    orphans, sponsors, payments = parse_masterlist(master)
    yearly, monthly = parse_report(report)

    s = ['begin;', '-- Sponsors (one per distinct name)']
    vals = [f"({q(v['name'])},{q(v['phone'])},{q(v['email'])},{q(v['address'])},{q(v['note'])})" for v in sponsors.values()]
    for part in chunks(vals, 200):
        s.append('insert into public.sponsors (name, phone, email, address, contact_note) values\n' + ',\n'.join(part) + '\non conflict (name_key) do nothing;')
    s.append('-- Orphans')
    cols = '(code_no,name,arabic_name,photo_ref,status,ngo,sc_code,gender,year_of_birth,father_name,mother_name,location,sponsor_id,payment_type,payment_mode,to_send,notes,contract_end_month,contract_end_year)'
    for part in chunks(orphans, 100):
        vs = []
        for o in part:
            sp = f"(select id from public.sponsors where name_key = {q(o['sponsor'])})" if o['sponsor'] else 'NULL'
            vs.append(f"({q(o['code'])},{q(o['name'])},{q(o['arabic'])},{q(o['photo'])},{q(o['status'])},{q(o['ngo'])},{q(o['sc'])},{q(o['gender'])},"
                      f"{o['yob'] or 'NULL'},{q(o['father'])},{q(o['mother'])},{q(o['loc'])},{sp},{q(o['ptype'])},{q(o['pmode'])},{q(o['tosend'])},{q(o['notes'])},"
                      f"{o['end_month'] or 'NULL'},{o['end_year'] or 'NULL'})")
        s.append(f'insert into public.orphans {cols} values\n' + ',\n'.join(vs) + '\non conflict (code_no) do nothing;')
    s.append('commit;')
    write(f'{out}/01_sponsors_orphans.sql', '\n'.join(s) + '\n')

    p = ['begin;', '-- Monthly payments (JAN 2025 .. DEC 2027)']
    for part in chunks(payments, 1500):
        vs = ',\n'.join(f"({q(c)},'{m}'::date,{a})" for c, m, a in part)
        p.append(f'insert into public.monthly_payments (orphan_id, month, amount)\n'
                 f'select o.id, v.month, v.amount from (values\n{vs}\n) as v(code_no, month, amount)\n'
                 f'join public.orphans o on o.code_no = v.code_no\non conflict (orphan_id, month) do nothing;')
    p.append('commit;')
    write(f'{out}/02_payments.sql', '\n'.join(p) + '\n')

    r = ['begin;']
    if yearly: r.append('insert into public.yearly_orphan_totals (year, total_orphans) values\n' + ',\n'.join(f'({y},{t})' for y, t in yearly) + '\non conflict (year) do update set total_orphans = excluded.total_orphans;')
    if monthly: r.append('insert into public.monthly_sponsorship_counts (year, month, total) values\n' + ',\n'.join(f'({y},{m},{t})' for y, m, t in monthly) + '\non conflict (year, month) do update set total = excluded.total;')
    r.append('commit;')
    write(f'{out}/03_report.sql', '\n'.join(r) + '\n')

    print(f'sponsors {len(sponsors)} | orphans {len(orphans)} | payment rows {len(payments)} | yearly {len(yearly)} | monthly counts {len(monthly)}')
    for k, v in warn.items(): print(f'  warning: {k}: {v}')
    print(f'written to {out}/')


if __name__ == '__main__':
    main()
