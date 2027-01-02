/* 짧은 글 공사 고침 (제이크, 2026-12-29). 통째로 붙여 넣고 한 번 실행한다. 두 번 실행해도 같다.
   12-27에 "글에 든 담은 것은 못 지운다"는 규칙을 걸었는데, 회원을 통째로 지울 때도 막았다.
   검사하는 때만 맨 끝으로 미룬다. 회원과 함께 글도 지워졌으면 통과하고, 담은 것만 지우려 하면 전처럼 막는다.
   글이나 담은 것은 하나도 안 건드린다. */
do $nm$
begin
  alter table public.room_bundle_items
    alter constraint room_bundle_items_item_id_fkey deferrable initially deferred;
end $nm$;

select case when condeferred and confdeltype = 'a' then '다 됐소. 이제 회원을 지울 수 있소.'
  else '안 바뀌었소. 이 줄을 그대로 보내 주시오.' end as "회원 지우기 고침"
from pg_constraint where conname = 'room_bundle_items_item_id_fkey';
