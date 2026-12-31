-- ---------------------------------------------------------------------------
-- 0011: the license text, rewritten to be enforceable.
--
-- 0003 seeded terms that describe the deal accurately but read as a summary of
-- it. What was missing is everything a contract needs once it is disputed: how
-- long the license lasts, that it is conditional on the payment staying cleared,
-- what happens when it is broken, who carries the risk of what the buyer
-- releases, which law governs it, and that the beat may not be fed to a model.
--
-- Both tiers get the same spine, because both carry the same terms — the only
-- difference remains whether anyone else can license the same beat afterwards.
--
-- The wording is editable at /admin/licenses, and this deliberately overwrites
-- whatever is there for the two seeded tiers: they are the defaults shipped with
-- the store, and a license missing these clauses is the thing being fixed. Terms
-- already snapshotted onto past orders are untouched, so what each buyer agreed
-- to stays exactly as it was.
-- ---------------------------------------------------------------------------

update public.license_types
set terms = 'LEASE LICENSE

1. WHAT YOU GET
A non-exclusive, worldwide, perpetual license to use the instrumental named on your order, in the ways set out below, together with the files listed at checkout. The license starts when your payment clears.

The producer remains the sole author and copyright owner of the instrumental, of its sound recording, and of every stem and file delivered. Nothing in this license assigns any of that to you.

2. WHAT YOU MAY DO
- Record your own vocals or instrumentation over the beat.
- Release the finished song commercially, on all streaming and download platforms, with no cap on streams or sales.
- Perform the song live, including paid performances.
- Use the finished song in monetized video content, including social platforms.
- Have the finished song mixed, mastered and distributed by third parties acting for you.

3. ROYALTIES AND CREDIT
- The producer is a 33% co-writer of any song built on the beat and is entitled to 33% of all songwriting and publishing royalties from it. Your master royalties — what your recording earns from streams and sales — are entirely yours.
- Register the finished song with your PRO, distributor or publisher listing the producer for that 33% writer share. Never register the instrumental on its own in your name.
- Credit the production to the producer in the title or description of anything you release.

4. WHAT YOU MAY NOT DO
- Sell, license, sub-license, give away, or redistribute the instrumental, or any stem or delivered file, on its own or in any form that is not your finished song.
- Claim sole authorship of the instrumental, or register it, or a song containing it, with a content-identification system in a way that asserts rights in the instrumental itself.
- Use the instrumental, or any file delivered with it, to train, fine-tune, evaluate or benchmark a machine-learning or generative model, or include it in any dataset for that purpose.
- Transfer this license to another artist or to a label. A label release needs its own license or an exclusive buyout.
- Use the beat in anything unlawful, or in a way that suggests the producer endorses a product, campaign, organization or candidate.

5. EXCLUSIVITY
This license is non-exclusive. The producer may continue to license this same beat to other artists, and may keep using it in a portfolio, showreel or promotional context. If you want it taken off the market, buy the Exclusive tier.

6. THE LICENSE DEPENDS ON THE PAYMENT
This license is conditional on your payment clearing and staying cleared. If the payment is reversed, charged back, disputed or reclaimed for any reason, this license terminates automatically at that moment, your download links are revoked, and any use of the beat after that point is copyright infringement.

7. BREACH
If you breach this license, the producer may terminate it on written notice. Where the breach can be put right, you have 14 days from that notice to do so; where it cannot, termination is immediate. On termination you must stop using the beat, take down anything containing it, and delete every copy of the files. Sections 3, 7, 8, 9 and 10 survive termination.

Unlicensed or out-of-license use is copyright infringement, and the producer may pursue takedowns, platform rights claims, and a claim for damages and legal costs so far as the law allows.

8. YOUR RESPONSIBILITY
Everything you add is yours to stand behind. You agree to defend the producer against, and cover, any claim, loss or reasonable legal cost arising from your recording, your lyrics, your artwork, how you released or promoted the song, any material you added, any clearance you did not obtain, or your breach of this license.

9. NO WARRANTY, AND LIMITED LIABILITY
The files are provided as they are. The producer does not promise that a file suits a particular purpose, that the song will earn anything, or that any platform will accept, keep up or monetize your release. To the fullest extent the law allows, the producer''s total liability under this license is limited to the amount you paid for it, and the producer is not liable for lost profits or for indirect, incidental, special or consequential loss.

10. THE REST
This license, and the terms of service published on the date of your purchase, are the whole agreement about it. It is governed by the law named in those terms. If any part of this license is unenforceable the rest still stands. The producer may transfer this license if the catalog changes hands; you may not.'
where slug = 'lease';

update public.license_types
set terms = 'EXCLUSIVE LICENSE

1. WHAT YOU GET
An exclusive, worldwide, perpetual license to use the instrumental named on your order, in the ways set out below, together with the files listed at checkout. The license starts when your payment clears.

The producer remains the sole author and copyright owner of the instrumental, of its sound recording, and of every stem and file delivered. Exclusivity is not a buyout: nothing in this license assigns the copyright to you.

2. WHAT YOU MAY DO
Everything a Lease allows, without limits: record, release, perform, broadcast, monetize and sync the finished song, with no cap on streams, sales, videos or performances. Third parties acting for you may mix, master and distribute it.

3. WHAT MAKES THIS EXCLUSIVE
- The beat is permanently withdrawn from sale the moment your payment clears. Nobody else can license it after you.
- It stays visible on the store, marked sold, so existing links keep working, but it cannot be bought again.
- Lease licenses already sold to other artists before your purchase remain valid on their original terms. The producer will tell you what, if anything, was already licensed.
- The producer may still use the beat in a portfolio, showreel or promotional context, but will not license it to another artist.

4. ROYALTIES AND CREDIT
Unchanged by exclusivity:
- The producer is a 33% co-writer of any song built on the beat and is entitled to 33% of all songwriting and publishing royalties from it. Your master royalties are entirely yours.
- Register the finished song with your PRO, distributor or publisher listing the producer for that 33% writer share. Never register the instrumental on its own in your name.
- Credit the production to the producer in the title or description of anything you release.

5. WHAT YOU MAY NOT DO
- Sell, license, sub-license, give away, or redistribute the instrumental, or any stem or delivered file, on its own or in any form that is not your finished song.
- Claim sole authorship of the instrumental, or register it, or a song containing it, with a content-identification system in a way that asserts rights in the instrumental itself.
- Use the instrumental, or any file delivered with it, to train, fine-tune, evaluate or benchmark a machine-learning or generative model, or include it in any dataset for that purpose.
- Transfer this license without the producer''s written consent. If the release moves to a label, the label takes on this license only with that consent.
- Use the beat in anything unlawful, or in a way that suggests the producer endorses a product, campaign, organization or candidate.

6. THE LICENSE DEPENDS ON THE PAYMENT
This license is conditional on your payment clearing and staying cleared. If the payment is reversed, charged back, disputed or reclaimed for any reason, this license terminates automatically at that moment, your download links are revoked, the beat may be returned to sale, and any use of it after that point is copyright infringement.

7. BREACH
If you breach this license, the producer may terminate it on written notice. Where the breach can be put right, you have 14 days from that notice to do so; where it cannot, termination is immediate. On termination you must stop using the beat, take down anything containing it, and delete every copy of the files. Sections 4, 7, 8, 9 and 10 survive termination.

Unlicensed or out-of-license use is copyright infringement, and the producer may pursue takedowns, platform rights claims, and a claim for damages and legal costs so far as the law allows.

8. YOUR RESPONSIBILITY
Everything you add is yours to stand behind. You agree to defend the producer against, and cover, any claim, loss or reasonable legal cost arising from your recording, your lyrics, your artwork, how you released or promoted the song, any material you added, any clearance you did not obtain, or your breach of this license.

9. NO WARRANTY, AND LIMITED LIABILITY
The files are provided as they are. The producer does not promise that a file suits a particular purpose, that the song will earn anything, or that any platform will accept, keep up or monetize your release. To the fullest extent the law allows, the producer''s total liability under this license is limited to the amount you paid for it, and the producer is not liable for lost profits or for indirect, incidental, special or consequential loss.

10. THE REST
This license, and the terms of service published on the date of your purchase, are the whole agreement about it. It is governed by the law named in those terms. If any part of this license is unenforceable the rest still stands. The producer may transfer this license if the catalog changes hands; you may not without consent.'
where slug = 'exclusive';
