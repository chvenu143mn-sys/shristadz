-- 20260913140000_fix_commerce_event_attribution.sql
-- Bug (found 2026-09-13): the events validator mapped the client's
-- targetId (a VIDEO id) into productLinkId for store_click/product_open
-- events, leaving video_id null. Creator analytics reads
-- interaction_events WHERE video_id = <video>, so store clicks and
-- product opens showed ZERO for every video on the analytics page.
-- Backfill: video_id := the mis-stored product_link_id (it holds the
-- video id); product_link_id := meta->>'productId' when present.
-- Going forward the validator sends videoId + productLinkId correctly.

update public.interaction_events e
set video_id = e.product_link_id,
    product_link_id = coalesce(e.meta->>'productId', null)
where e.event_type in ('store_click', 'product_open')
  and e.video_id is null
  and e.product_link_id is not null
  and exists (select 1 from public."Video" v where v."id" = e.product_link_id);

-- Rows where meta carried no productId keep product_link_id null but at
-- least regain their video attribution (already covered above). Any row
-- whose meta productId points at a real ProductLink is fully repaired;
-- verify counts afterwards.
