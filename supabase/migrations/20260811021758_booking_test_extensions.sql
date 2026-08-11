-- Keep database-test and GiST operator-class extensions out of public while
-- recording the test foundation installed by the linked pgTAP runner.
create extension if not exists pgtap with schema extensions;

do $$
begin
  if exists (
    select 1
      from pg_extension e
      join pg_namespace n on n.oid = e.extnamespace
     where e.extname = 'btree_gist'
       and n.nspname <> 'extensions'
       and e.extrelocatable
  ) then
    alter extension btree_gist set schema extensions;
  end if;
end;
$$;
