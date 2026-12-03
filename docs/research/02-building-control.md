# 02 — Building-control layer for a private residential building in Bangkok

Research date: 2 December 2026. Scope: the building-control instruments (not the Comprehensive Plan zoning, not GIS data).

## How to read this report

Every rule carries a verification tag:

- **[P]** = I read the Thai legal text itself. For the Act, the ministerial regulations and the BMA ordinance this means the consolidated copies hosted by the Association of Siamese Architects (ASA) law archive, which reproduce the Royal Gazette text with amendment footnotes. They are unofficial consolidations; I did not open the Gazette or Krisdika originals.
- **[P-img]** = primary text, but the PDF text layer was unreadable, so I read rendered page images.
- **[S]** = secondary source only (news, academic paper, practitioner article).
- **[K]** = my own background knowledge of Thai practice, not checked against a source in this session. Treat as a lead, not a fact.

Thai quotations are transcribed from PDFs whose text layer drops some tone marks; I restored standard spelling. Check against the Gazette before quoting them in anything formal.

Abbreviations: **BCA** = Building Control Act B.E. 2522; **MR 55** = Ministerial Regulation No. 55 (B.E. 2543); **MR 33** = Ministerial Regulation No. 33 (B.E. 2535); **BMA-O** = Bangkok Metropolitan Administration Ordinance on Building Control B.E. 2544; **W** = width of the public road (right-of-way, เขตทาง); **H** = building height.

---

## A. Governing instruments and which prevails

### A.1 The instruments (verified list)

| # | Instrument | What it governs for a condo | Latest amendment found | Tag |
|---|---|---|---|---|
| 1 | Building Control Act B.E. 2522 (1979), amended by Acts No. 2 (2535), No. 3 (2543), No. 4 (2550), No. 5 (2558) | Enabling law; hierarchy rules in ss. 8–13 | No. 5 (2558) | [P] |
| 2 | MR 55 (B.E. 2543) | General building form for all buildings: road setback, 2:1 height rule, boundary setbacks for buildings under 23 m, open space, distance between buildings | Amended by MR 58 (2546), MR 61 (2550), MR 66 (2559), MR 68 (2563) | [P] |
| 3 | MR 33 (B.E. 2535) | High-rise (≥ 23 m) and extra-large (≥ 10,000 m²) buildings: road frontage, 6 m setback, 6 m fire road, FAR 10:1, 30% open space | Amended by MR 42 (2537), MR 50 (2540), MR 69 (2564) | [P] |
| 4 | BMA Ordinance on Building Control B.E. 2544 (2001) | Bangkok-specific additions: height rule, road setback, open space as % of site, clear space around buildings, parking | No amendment listed; reported still in force July 2026 | [P] text; [S] status |
| 5 | MR 7 (B.E. 2517) on parking (issued under the 1936 Act, kept alive), amended by MR 41 (2537) and MR 64 (2555) | National parking numbers; Bangkok figures match the BMA-O | MR 64 (2555) | [P] for MR 7; MR 41 not read (unreadable encoding) |
| 6 | Area-specific BMA ordinances "prescribing areas where construction of certain buildings is prohibited" (roughly 50 in force) and one Ministry of Interior regulation of 2547 for the Suvarnabhumi area | Overlays: height caps, no-build strips. See topic 10 | Various, latest 2565/2567 | List [S]; three read [P]/[P-img] |
| 7 | Ministry of Natural Resources and Environment notification on projects requiring an EIA, B.E. 2566 (gazetted 5 Jan 2567) | EIA triggers. See topic 9 | A draft amendment was in public hearing Dec 2567; enactment not confirmed | [P-img] |
| 8 | Bangkok Comprehensive Plan: Ministerial Regulation B.E. 2556, amended by BMA Ordinance B.E. 2569 (gazetted 13 Mar 2569; the part I read concerns factory uses) | Zoning, FAR, OSR. Out of scope, but it outranks items 2–4 on conflict | 2569 | [P] for definitions only |

Additions to the list you gave me:

- **MR 61 (2550)** replaced clause 48 of MR 55 (distance between buildings on one plot). Old summaries of clause 48 are wrong.
- **MR 68 (2563)** added definitions of "building line" (แนวอาคาร) and "blank wall" (ผนังทึบ) to MR 55, and a paragraph to clause 44 excluding rooftop structures from height.
- **MR 50 (2540)** rewrote clauses 2–8 of MR 33. Any source quoting the 1992 wording (for example FAR or setback figures from before 1997) is stale.
- **MR 69 (2564)** amended MR 33 on fire safety only; it did not touch the envelope clauses.
- **BMA Ordinance B.E. 2566** (gazetted 22 Mar 2566) repealed eleven old Bangkok ordinances, including the residential-zone ordinances for Yannawa, Bang Rak, Pathum Wan and Phaya Thai. Blogs that still cite those are out of date. [P]

Pending, not in force as far as I could find: a draft ministerial regulation amending MR 33 (Cabinet approved in principle, Aug 2023) that tightens fire safety and adds a definition of เขตทาง; a BMA green-space ordinance (first reading July 2023) that would require 50% of open space to be green. [S]

Sources: ASA law index https://asa.or.th/laws-and-regulations/cba/ ; Act https://download.asa.or.th/03media/04law/cba/cba22-upd60.pdf ; MR 55 https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68(bm).pdf ; MR 33 https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf ; BMA-O https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf ; MR 7 https://download.asa.or.th/03media/04law/cba/mr/mr17-07-upd64.pdf ; repeal ordinance https://download.asa.or.th/03media/04law/cba/bb/bb66.pdf ; status article https://www.thansettakij.com/real-estate/662874 ; draft MR 33 amendment https://www.thansettakij.com/real-estate/574653

### A.2 Hierarchy as written in the Act [P]

- **s. 9**: once a ministerial regulation covers a matter, local governments must follow it, except as s. 10 allows. "ในกรณีที่ได้มีการออกกฎกระทรวงกำหนดเรื่องใดตามมาตรา 8 แล้ว ให้ราชการส่วนท้องถิ่นถือปฏิบัติตามกฎกระทรวงนั้น เว้นแต่เป็นกรณีตามมาตรา 10"
- **s. 10(1)**: a local ordinance may add detail without contradicting the ministerial regulation. **s. 10(2)**: a local ordinance may contradict it for special local reasons, but only with Building Control Committee consent and ministerial approval.
- **s. 12**: town-planning law beats both. "กฎกระทรวงที่ออกตามมาตรา 8 หรือข้อบัญญัติท้องถิ่นที่ออกตามมาตรา 9 หรือมาตรา 10 ถ้าขัดหรือแย้งกับกฎหมายว่าด้วยการผังเมืองให้บังคับตามกฎหมายว่าด้วยการผังเมือง" (if a ministerial regulation or local ordinance conflicts with town-planning law, town-planning law governs).

The BMA-O states its own basis as s. 9 and s. 10(1) (its closing note cites "มาตรา 9 และมาตรา 10(1)"). So on the face of the Act it supplements MR 55 and MR 33 and cannot lawfully relax them.

### A.3 Disagreement you need to know about

- **Legal reading (mine, from ss. 9–10):** in Bangkok both layers apply together. Where the BMA-O is stricter or more detailed, follow it. Where it is looser than a ministerial regulation, the ministerial regulation still binds.
- **Practitioner reading [S]:** a consumer-facing property article says that where the local building line differs from MR 55 the locality "ยึดตามข้อบังคับท้องถิ่นเป็นหลัก" (follows the local rule as the main one), and applies the BMA-O numbers alone. https://www.checkraka.com/house/article/131039
- I found no Building Control Committee ruling or court decision settling this for the specific clauses below.

**Recommendation for the tool:** evaluate both instruments and take the stricter result for each check. That is safe under either reading. The places where the two readings give different answers are flagged in topics 1, 3 and 5.

Order of application for a condo in Bangkok: (1) Comprehensive Plan and area overlays, (2) MR 33 if the building is high-rise or extra-large, (3) MR 55, (4) BMA-O, all cumulative.

---

## 1. Setback from the public road

### 1.1 General rule: MR 55 clause 41 and BMA-O clause 50 [P]

Thai text (MR 55 cl. 41): "อาคารที่ก่อสร้างหรือดัดแปลงใกล้ถนนสาธารณะที่มีความกว้างน้อยกว่า 6 เมตร ให้ร่นแนวอาคารห่างจากกึ่งกลางถนนสาธารณะอย่างน้อย 3 เมตร" (a building near a public road narrower than 6 m must set its building line back at least 3 m from the road centreline).

For a building over 2 storeys or over 8 m (cl. 41 para. 2): "(1) ถ้าถนนสาธารณะนั้นมีความกว้างน้อยกว่า 10 เมตร ให้ร่นแนวอาคารห่างจากกึ่งกลางถนนสาธารณะอย่างน้อย 6 เมตร (2) ...ตั้งแต่ 10 เมตรขึ้นไป แต่ไม่เกิน 20 เมตร ให้ร่นแนวอาคารห่างจากเขตถนนสาธารณะอย่างน้อย 1 ใน 10 ของความกว้างของถนนสาธารณะ (3) ...เกิน 20 เมตรขึ้นไป ให้ร่นแนวอาคารห่างจากเขตถนนสาธารณะอย่างน้อย 2 เมตร".

Computable form, for any condo that is over 2 storeys, over 8 m, or a "large building":

| Road width W | Minimum setback | Measured from |
|---|---|---|
| W < 6 m | 3 m (this floor applies to every building) and 6 m for the condo | road **centreline** |
| W < 10 m | 6 m | road **centreline** |
| 10 m ≤ W ≤ 20 m | W / 10 | road **boundary** (เขตถนน) |
| W > 20 m | 2 m | road **boundary** |

- What is measured: the **building line** (แนวอาคาร), defined in MR 55 cl. 1 (added by MR 68) as "แนวผนัง เสา หรือบันไดที่อยู่ด้านนอกสุดของอาคาร ยกเว้นบันไดหนีไฟภายนอกอาคารที่มีลักษณะโปร่ง" (the outermost wall, column or stair line, excluding open external fire-escape stairs).
- BMA-O cl. 50 is identical in numbers. It adds "large building" to the list of buildings caught, and it exempts residential buildings of at most 3 storeys or 10 m with at most 1,000 m². That exemption is looser than MR 55 (which catches anything over 2 storeys or 8 m); under the legal reading in A.3, MR 55 still applies. It does not matter for a condo over 1,000 m².
- BMA-O cl. 50 para. 1 adds that nothing may project into the 3 m-from-centreline strip except a boundary fence or wall up to 2 m high.
- Implementation: for W < 10 m, buffer the road centreline by 6 m and subtract from the plot. For W ≥ 10 m, buffer the road boundary by max(W/10, 2 m), capped as in the table.

### 1.2 High-rise or extra-large building: MR 33 clause 4 [P]

"ส่วนที่เป็นขอบเขตนอกสุดของอาคารสูงหรืออาคารขนาดใหญ่พิเศษไม่ว่าจะอยู่ในระดับเหนือพื้นดินหรือต่ำกว่าระดับพื้นดินต้องห่างจากเขตที่ดินของผู้อื่นหรือถนนสาธารณะไม่น้อยกว่า 6.00 เมตร ทั้งนี้ ไม่รวมถึงส่วนที่เป็นฐานรากของอาคาร"

Computable: every part of the building's outermost extent, above or below ground (so balconies, eaves and basements count; foundations do not), must be at least **6.00 m** from the public road and from any other owner's land. This is measured from the road boundary, not the centreline. It replaces the W/10 and 2 m rows above whenever it is larger, which is always.

### 1.3 Related road-side rules [P]

- **Corner chamfer.** MR 55 cl. 5: a fence or wall at the corner of public roads 3 m or wider meeting at less than 135° must be chamfered by at least 4 m, at equal angles to both roads. BMA-O cl. 51 applies this to roads from 3 m up to 8 m wide and forbids any fence, wall or building part in the chamfer.
- **Public waterways (khlongs).** MR 55 cl. 42: waterway under 10 m wide → building line at least 3 m from the waterway boundary; 10 m or wider → 6 m; large water bodies (lake, sea) → 12 m. Parking areas, fences, bridges and piers are exempt.
- **Projections.** MR 55 cl. 43: the lowest part of any eave or architectural projection on the road side must be at least 3.25 m above footpath level.
- **Buildings not on a public way.** BMA-O cl. 52(6) and cl. 53: see topic 5.3.

---

## 2. Height limit related to the road

### 2.1 The 2:1 rule: MR 55 clause 44 and BMA-O clause 49 [P]

MR 55 cl. 44: "ความสูงของอาคารไม่ว่าจากจุดหนึ่งจุดใด ต้องไม่เกินสองเท่าของระยะราบ วัดจากจุดนั้นไปตั้งฉากกับแนวเขตด้านตรงข้ามของถนนสาธารณะที่อยู่ใกล้อาคารนั้นที่สุด" (the height of a building at any point must not exceed twice the horizontal distance measured from that point perpendicular to the opposite-side boundary of the public road nearest the building).

BMA-O cl. 49 says the same with "แนวถนนด้านตรงข้าม" (the opposite road line).

Computable: for every point P of the building, **H(P) ≤ 2 × d(P)**, where d(P) is the horizontal perpendicular distance from P to the far-side boundary of the nearest public road. Geometrically the envelope is a plane that starts at ground level on the far side of the road and rises at 2 vertical : 1 horizontal (about 63.4°). At a façade set back s from the near road boundary, the limit is 2 × (W + s).

How height is measured for this rule (cl. 44 para. 2): "ความสูงของอาคารให้วัดแนวดิ่งจากระดับถนนหรือระดับพื้นดินที่ก่อสร้างขึ้นไปถึงส่วนของอาคารที่สูงที่สุด สำหรับอาคารทรงจั่วหรือปั้นหยาให้วัดถึงยอดผนังของชั้นสูงสุด" (vertically from road level or the construction ground level to the highest part of the building; for gable or hip roofs, to the top of the wall of the top storey). The BMA-O definition (cl. 5(7)) says from road level only.

Rooftop exclusion (cl. 44 para. 3, added by MR 68): other structures that are themselves "buildings" under the Act and stand on the roof (signs, tanks, antenna structures) are not added to the building's height.

### 2.2 Two roads of different widths [P]

- **Through plot (MR 55 cl. 45).** "อาคารหลังเดียวกันซึ่งมีถนนสาธารณะสองสายขนาดไม่เท่ากันขนาบอยู่ เมื่อระยะระหว่างถนนสาธารณะสองสายนั้นไม่เกิน 60 เมตร และส่วนกว้างของอาคารตามแนวถนนสาธารณะที่กว้างกว่าไม่เกิน 60 เมตร ความสูงของอาคาร ณ จุดใดต้องไม่เกินสองเท่าของระยะราบที่ใกล้ที่สุดจากจุดนั้นไปตั้งฉากกับแนวเขตถนนสาธารณะด้านตรงข้ามของสายที่กว้างกว่า". Computable: if the two roads flank the building, are at most 60 m apart, and the building is at most 60 m wide along the wider road, then use the **wider** road for the whole building.
- **Corner plot (MR 55 cl. 46).** Height at any point ≤ 2 × distance to the far boundary of the **wider** road, and "ความยาวของอาคารตามแนวถนนสาธารณะที่แคบกว่าต้องไม่เกิน 60 เมตร" (the building's length along the narrower road must not exceed 60 m). Row buildings: 15 m.
- **Very wide road nearby (BMA-O cl. 49 para. 2).** If the building is on, or within 100 m of, a public road at least 80 m wide and has an access at least 12 m wide to it, height is computed from the widest road.

The BMA-O has no through-plot or corner clause. Because the ordinance only supplements MR 55, clauses 45 and 46 should apply in Bangkok; I could not find an official statement confirming that. What happens to the part of a corner building beyond 60 m along the narrow road is not stated in the text. The cautious reading is that the wider-road benefit is lost for that part and the narrow road governs it.

### 2.3 Known interpretive problems [S]

An academic review of court cases (BUILT journal, 2024) reports recurring disputes over which road is "nearest", how road width is established, and whether a road is public. In one Sukhumvit 23 case the administrative courts treated the road used as the building's entrance and exit as the relevant public road, even though another road was physically closer. https://ph02.tci-thaijo.org/index.php/BUILT/article/view/255703

For the tool: let the user pick the governing road, default to the fronting road, and show the result for the nearest road as a warning when they differ.

---

## 3. Setbacks from side and rear plot boundaries

### 3.1 Building under 23 m and under 10,000 m² (not high-rise, not extra-large)

**MR 55 clause 50 [P]:** "ผนังของอาคารที่มีหน้าต่าง ประตู ช่องระบายอากาศหรือช่องแสง หรือระเบียงของอาคารต้องมีระยะห่างจากแนวเขตที่ดิน ดังนี้ (1) อาคารที่มีความสูงไม่เกิน 9 เมตร ผนังหรือระเบียงต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 2 เมตร (2) อาคารที่มีความสูงเกิน 9 เมตร แต่ไม่ถึง 23 เมตร ผนังหรือระเบียงต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 3 เมตร"

- Wall with a window, door, vent, light opening, or a balcony: H ≤ 9 m → at least 2 m; 9 m < H < 23 m → at least 3 m. The threshold is the height of the building, so in a 20 m building the ground-floor windows also need 3 m.
- Wall closer than that must be a **blank wall** and at least **0.50 m** from the boundary, with a 1.80 m blank parapet at roof level on that side. It may sit on the boundary only if the building is at most 15 m high and the neighbour consents in writing.
- Blank wall (MR 55 cl. 1): no window, door, vent or light opening. Glass block at least 9 cm thick, starting at least 1.80 m above floor level and covering at most 10% of that wall's area per storey, still counts as blank.

**BMA-O clause 54 [P]:** "ช่องเปิด ประตู หน้าต่าง ช่องระบายอากาศ หรือริมระเบียงสำหรับชั้น 2 ลงมาหรือสูงไม่เกิน 9 เมตร ต้องอยู่ห่างเขตที่ดินไม่น้อยกว่า 2 เมตร และสำหรับชั้น 3 ขึ้นไปหรือสูงเกิน 9 เมตร ต้องห่างไม่น้อยกว่า 3 เมตร". This is by storey: openings on storeys 1–2 (or up to 9 m) need 2 m; storey 3 and above (or above 9 m) need 3 m.

**BMA-O clause 55 [P]:** "อาคารที่มีความสูงไม่เกิน 15 เมตร ต้องมีที่ว่างโดยรอบอาคารไม่น้อยกว่า 1 เมตร ... อาคารที่มีความสูงเกิน 15 เมตร ต้องมีที่ว่างโดยรอบอาคารไม่น้อยกว่า 2 เมตร". Clear open space all round the building: 1 m if H ≤ 15 m, 2 m if H > 15 m. It cannot be shared with another building's clear space, except with that of a high-rise or extra-large building. Houses up to 300 m² are exempt (cl. 56), which is irrelevant for a condo.

Where the instruments differ, and the stricter combination for the tool:

| Case | MR 55 | BMA-O | Stricter (use this) |
|---|---|---|---|
| Opening or balcony, building H ≤ 9 m | 2 m | 2 m | 2 m |
| Opening or balcony on storeys 1–2, building 9 m < H < 23 m | 3 m | 2 m | 3 m |
| Opening or balcony on storey 3+, building under 23 m | 3 m | 3 m | 3 m |
| Blank wall, H ≤ 15 m | 0.5 m (or 0 with consent) | 1 m all round | 1 m |
| Blank wall, 15 m < H < 23 m | 0.5 m | 2 m all round | 2 m |

Under the practitioner reading in A.3, row 2 would be 2 m. The difference is 1 m on the lower two storeys.

### 3.2 High-rise or extra-large building [P]

MR 33 cl. 4 (quoted in 1.2): **6.00 m** from every other owner's boundary and from the public road, for the outermost extent above and below ground, whether or not the wall has openings. No blank-wall or party-wall exception exists in the text.

MR 33 cl. 3: "อาคารสูงหรืออาคารขนาดใหญ่พิเศษต้องจัดให้มีถนนที่มีผิวการจราจรกว้างไม่น้อยกว่า 6.00 เมตร ที่ปราศจากสิ่งปกคลุมโดยรอบอาคาร เพื่อให้รถดับเพลิงสามารถเข้าออกได้โดยสะดวก" (a road with a carriageway at least 6.00 m wide, free of anything covering it, all round the building for fire engines). It may lie inside statutory no-build strips, and where a road-widening line exists the width is counted from that line. In practice this road occupies the 6 m setback [K].

### 3.3 Parking structures [P]

- BMA-O cl. 96: a wall of a parking building closer than 3 m to another owner's land or another building must be a fire wall with no openings.
- BMA-O cl. 95(1): an above-ground parking floor ventilated naturally needs openings of at least 20% of that floor's area and at least 3 m of open space to adjacent land or other buildings. cl. 97: a public way at least 3 m wide, plus the road setback, counts as that open space.

---

## 4. Building classes and their triggers

Class thresholds are measured differently from the 2:1 rule: height runs from construction ground level to the **roof-deck floor** (see topic 8).

| Class | Trigger | Clause | Tag |
|---|---|---|---|
| Multi-unit residential (อาคารอยู่อาศัยรวม) | "อาคารหรือส่วนใดส่วนหนึ่งของอาคารที่ใช้เป็นที่อยู่อาศัยสำหรับหลายครอบครัว โดยแบ่งออกเป็นหน่วยแยกจากกันสำหรับแต่ละครอบครัว" (a building or part used as dwellings for several families, divided into separate units). BMA-O adds shared or separate bathrooms, corridors, stairs or lifts, and includes dormitories. | MR 55 cl. 1; BMA-O cl. 5(113) | [P] |
| Large building (อาคารขนาดใหญ่) | Total floor area of all storeys, or of any one storey, in one building **> 2,000 m²**; or height **≥ 15.00 m** with total floor area **> 1,000 m²** (MR 55 caps this second limb at 2,000 m²; the BMA-O does not, with the same result) | MR 55 cl. 1; BMA-O cl. 5(101) | [P] |
| High-rise (อาคารสูง) | "อาคารที่บุคคลอาจเข้าอยู่หรือเข้าใช้สอยได้โดยมีความสูงตั้งแต่ 23.00 เมตรขึ้นไป" (occupiable building **≥ 23.00 m**) | MR 33 cl. 1; BMA-O cl. 5(110) | [P] |
| Extra-large (อาคารขนาดใหญ่พิเศษ) | Residential or other use with total floor area of all storeys, or of any one storey, in one building **≥ 10,000 m²** | MR 33 cl. 1; BMA-O cl. 5(102) | [P] |

Floor area (พื้นที่อาคาร, MR 33 cl. 1): floor area of each storey that people can occupy, within the outer edge of beams or walls, including verandas and balconies, excluding the roof deck and stairs outside the roof.

### 4.1 Extra requirements by class

**Multi-unit residential [P]:** each unit at least 20 m² internal (MR 55 cl. 19); corridors at least 1.50 m (cl. 21); open space under MR 55 cl. 33 and BMA-O cl. 52 (topic 5). No frontage, road-width, FAR or coverage figure of its own in the building-control instruments.

**Large building [P]:** caught by the road setback in BMA-O cl. 50; parking at 1 space per 120 m² (topic 6). The building-control instruments set no minimum road width or frontage for a large building as such. The Comprehensive Plan does tie residential floor area to road width (for example it restricts multi-unit residential over 10,000 m² in some zones unless on a road of at least 30 m or within 500 m of a station); that belongs to the zoning researcher.

**High-rise or extra-large (MR 33) [P]:**

| Requirement | Computable statement | Clause |
|---|---|---|
| Frontage and road, total floor area ≤ 30,000 m² | One side of the plot at least **12.00 m** long must adjoin a public road with right-of-way at least **10.00 m**, which stays at least 10.00 m wide continuously until it joins another public road at least 10.00 m wide | cl. 2 para. 1 |
| Frontage and road, total floor area > 30,000 m² | Same, with **18.00 m** in place of 10.00 m | cl. 2 para. 2 |
| Access strip | The plot must be at least 12.00 m wide continuously from that frontage to the building's location, and that land must be kept clear for fire-engine access | cl. 2 para. 3 |
| Fire road | Carriageway at least 6.00 m wide, uncovered, all round the building | cl. 3 |
| Setback | At least 6.00 m from others' land and from the public road, above and below ground | cl. 4 |
| FAR | Total floor area of all buildings on the plot ÷ plot area ≤ **10 : 1** | cl. 5 |
| Open space | Residential: at least **30%** of the plot area. Other uses: 10% | cl. 6 |
| Basements | No dwelling below ground level; 3 or more basement levels, or 7.00 m or more below road level, need lifts and pressurised fire stairs | cl. 7, cl. 8 |
| Exemption | MR 33 does not apply to purpose-designed mechanical car-park buildings | cl. 1 bis |

Thai text, cl. 2 para. 1: "ที่ดินที่ใช้เป็นที่ตั้งของอาคารสูงหรืออาคารขนาดใหญ่พิเศษที่มีพื้นที่อาคารรวมกันทุกชั้นไม่เกิน 30,000 ตารางเมตร ต้องมีด้านหนึ่งด้านใดของที่ดินนั้นยาวไม่น้อยกว่า 12.00 เมตร ติดถนนสาธารณะที่มีเขตทางกว้างไม่น้อยกว่า 10.00 เมตร ยาวต่อเนื่องกันโดยตลอดจนไปเชื่อมต่อกับถนนสาธารณะอื่นที่มีเขตทางกว้างไม่น้อยกว่า 10.00 เมตร".

Thai text, cl. 5: "ต้องมีค่าสูงสุดของอัตราส่วนพื้นที่อาคารรวมกันทุกชั้นของอาคารทุกหลังต่อพื้นที่ดินที่ใช้เป็นที่ตั้งอาคารไม่เกิน 10 ต่อ 1".

The plot for these ratios (พื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร) is the land put forward for the permit, one title deed or several contiguous ones.

The regulations contain no site-coverage figure as such. The 30% open-space rule makes maximum coverage 70% of the plot.

---

## 5. Open space and site coverage, and how they combine with the zoning OSR

### 5.1 The three open-space rules [P]

| Instrument | Rule for residential | Base |
|---|---|---|
| MR 55 cl. 33(1) | "อาคารอยู่อาศัย และอาคารอยู่อาศัยรวม ต้องมีที่ว่างไม่น้อยกว่า 30 ใน 100 ส่วนของพื้นที่ชั้นใดชั้นหนึ่งที่มากที่สุดของอาคาร" | 30% of the **largest single storey** of the building |
| BMA-O cl. 52(1) | "อาคารอยู่อาศัย ต้องมีที่ว่างไม่น้อยกว่า 30 ใน 100 ส่วนของพื้นที่ที่ดิน" | 30% of the **plot area** |
| MR 33 cl. 6(1) | "อาคารที่อยู่อาศัยต้องมีที่ว่างไม่น้อยกว่าร้อยละ 30 ของพื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร" | 30% of the **plot area** (high-rise or extra-large only) |

The BMA-O base is the stricter one whenever the footprint is smaller than the plot, so in Bangkok use **open space ≥ 0.30 × plot area**, which is the same as footprint ≤ 0.70 × plot area. A mixed building with any dwelling use takes the 30% figure, not 10%.

### 5.2 What counts as open space [P]

MR 55 cl. 1, MR 33 cl. 1 and BMA-O cl. 5(36), same wording: "พื้นที่อันปราศจากหลังคาหรือสิ่งก่อสร้างปกคลุม ซึ่งพื้นที่ดังกล่าวอาจจะจัดให้เป็นบ่อน้ำ สระว่ายน้ำ บ่อพักน้ำเสีย ที่พักมูลฝอย ที่พักรวมมูลฝอย หรือที่จอดรถ ที่อยู่ภายนอกอาคารก็ได้ และให้หมายความรวมถึงพื้นที่ของสิ่งก่อสร้างหรืออาคารที่สูงจากระดับพื้นดินไม่เกิน 1.20 เมตร และไม่มีหลังคาหรือสิ่งก่อสร้างปกคลุมเหนือระดับนั้น".

Computable: an area counts if nothing roofs or covers it. Ponds, pools, wastewater tanks, refuse areas and outdoor parking count. The top of a structure no more than **1.20 m** above ground with nothing above it also counts, so a basement or low podium deck up to 1.20 m high does not reduce open space. Ground under an elevated link bridge built to MR 55 cl. 32/1 also counts (cl. 32/2).

### 5.3 Front open space for buildings not on a public way: BMA-O cl. 52(6) and cl. 53 [P]

- A building over 2 storeys or over 8 m that is **not** on a public way needs front open space at least 6 m wide, or **12 m** if over 3 storeys. That space must run continuously for at least 1/6 of the building's outer perimeter and connect to a public way by an internal road at least 6 m wide (clear height 5 m if it passes under a building).
- A building is treated as being on a public way, and so exempt, only if the building line facing the public way is longer than 1/8 of the building's outer perimeter and no more than 20 m from the public way.

### 5.4 Combination with the Comprehensive Plan OSR [P for the plan wording]

The 2556 plan defines OSR as open space ÷ total floor area of all buildings, and each zone clause adds "แต่อัตราส่วนของที่ว่างต้องไม่ต่ำกว่าเกณฑ์ขั้นต่ำของที่ว่างอันปราศจากสิ่งปกคลุมตามกฎหมายว่าด้วยการควบคุมอาคาร" (but the open space must not be below the minimum open space under building-control law), plus at least 50% of the open space as permeable planted ground.

Computable: **required open space = max(0.30 × plot area, OSR × total floor area)**. The building-control 30% is a floor; the zoning OSR can only raise it. https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf

---

## 6. Parking

### 6.1 How many spaces: BMA-O clauses 83–85 [P]

- cl. 83(3): parking is required for "อาคารอยู่อาศัยรวมหรืออาคารชุด ที่มีพื้นที่ห้องชุดแต่ละห้องชุดตั้งแต่ 60 ตารางเมตรขึ้นไป" (multi-unit residential or condominium where a unit is 60 m² or more).
- cl. 84(3): "ให้มีที่จอดรถ 1 คันต่อ 1 ห้องชุด" (1 space per unit).
- cl. 84(16): "อาคารขนาดใหญ่ ให้มีที่จอดรถ 1 คันต่อพื้นที่อาคาร 120 ตารางเมตร หรือให้มีที่จอดรถตามจำนวนที่กำหนดของแต่ละประเภทของอาคาร ... ทั้งนี้ ให้ถือที่จอดรถจำนวนที่มากกว่าเป็นเกณฑ์บังคับ" (large building: 1 space per 120 m² of floor area, or the sum of the per-use requirements, whichever is greater).
- cl. 85: compare the per-use total with the per-building-type total and take the larger; any fraction rounds up to a whole space per use type.

Computable, for a condo that is a large building:

**N = max( number of units with area ≥ 60 m² , ceil(total floor area ÷ 120) )**, plus the per-use requirement for any shops, offices or restaurants in the podium.

For a condo that is not a large building, only units of 60 m² or more generate a requirement.

National MR 7 (2517) cl. 2–3 gives the same Bangkok numbers (1 per dwelling unit of 60 m² or more; large building 1 per 120 m², greater governs), so there is no conflict. [P]

Open point: whether "floor area" in the 1-per-120 calculation includes the parking floors themselves. The text says พื้นที่อาคาร, whose definition includes all occupiable floors. I have heard that BMA practice deducts parking area, but could not confirm it [K]. Make this a toggle and default to including it.

### 6.2 Geometry that drives podium size [P]

| Item | Requirement | Clause |
|---|---|---|
| Stall, perpendicular | at least 2.40 × 5.00 m | BMA-O cl. 86(1) |
| Stall, parallel or under 30° | at least 2.40 × 6.00 m | cl. 86(2) |
| Stall, angled 30° or more | at least 2.40 × 5.50 m | cl. 86(3) |
| Aisle | 3.50 m (under 30°), 5.50 m (30–60°), 6.00 m (over 60°) | cl. 88 |
| Site entrance | at least 6.00 m two-way, 3.50 m one-way | cl. 88 |
| Entrance position | centreline at least 20 m from the start of a junction curve; at least 50 m from the foot of a bridge ramp | cl. 89, cl. 91 |
| Access road | 15 or more spaces: entrance must join a public way at least 6 m wide that continues to a wider public way | cl. 90 |
| Ramps | at most 15% straight, 12% curved with inner radius at least 6 m; landing every 5 m of rise | cl. 99 |
| Off-site parking | on a non-contiguous deed, within 200 m walking distance | cl. 87 |
| Mechanical parking | queue length 20 m (6 m for up to 20 cars, 60 m or 10 queuing cars above 200 cars) | cl. 103 |

A planning figure of roughly 25–35 m² gross per car including aisles and ramps is common in practice [K].

### 6.3 Does parking floor area count toward FAR?

**Yes, on the texts I read.** [P]

- MR 33's FAR 10:1 uses total floor area of all storeys, and the floor-area definition excludes only the roof deck and stairs outside the roof.
- The 2556 Comprehensive Plan defines FAR as "อัตราส่วนพื้นที่อาคารรวมทุกชั้นของอาคารทุกหลังต่อพื้นที่ดินที่ใช้เป็นที่ตั้งอาคาร" (total floor area of all storeys of all buildings to plot area) with no parking exclusion. The only exclusion is in cl. 54: **additional public** parking provided near listed stations under the FAR-bonus scheme is left out of FAR and OSR.

So a parking podium consumes FAR. This is the zoning researcher's instrument; please have them confirm that nothing in the plan's annexes or later practice changes it. For mechanical parking, BMA-O cl. 105 says floor area is counted per car space plus any area people can use.

---

## 7. Distance between buildings on the same plot; building length and footprint

### 7.1 Buildings under 23 m: MR 55 clause 48 as replaced by MR 61 (2550) [P]

| Wall A | Wall B | Minimum distance |
|---|---|---|
| Openings or balcony, A ≤ 9 m | Openings or balcony, B ≤ 9 m | 4 m |
| Openings or balcony, A ≤ 9 m | Openings or balcony, 9 m < B < 23 m | 5 m |
| Openings or balcony, 9 m < A < 23 m | Openings or balcony, 9 m < B < 23 m | 6 m |
| Blank wall, A ≤ 15 m | Openings or balcony, B ≤ 9 m | 2 m |
| Blank wall, A ≤ 15 m | Openings or balcony, 9 m < B < 23 m | 3 m |
| Blank wall, 15 m < A < 23 m | Openings or balcony, B ≤ 9 m | 2.5 m |
| Blank wall, 15 m < A < 23 m | Openings or balcony, 9 m < B < 23 m | 3.5 m |
| Blank wall, 15 m < A < 23 m | Blank wall, 15 m < B < 23 m | 1 m |

Where a blank wall is involved, the roof parapet on that side must be blank and 1.80 m high.

In Bangkok also apply BMA-O cl. 55: each building needs its own 1 m (H ≤ 15 m) or 2 m (H > 15 m) of clear space, not shareable. Two blank-walled buildings over 15 m therefore need 4 m between them, not 1 m.

### 7.2 High-rise or extra-large buildings

MR 33 gives no building-to-building distance. The 6 m fire road must run all round each such building (cl. 3), so two towers at ground level need at least one 6 m road between them [P for cl. 3; the "one shared road is enough" reading is K]. Towers on a shared podium are one building for this purpose in practice [K].

### 7.3 Building length or footprint

No maximum length or footprint for a condo in MR 55, MR 33 or the BMA-O [P]. The only length figures are:

- 40 m and 10 units for row buildings (MR 55 cl. 4), not applicable to a condo;
- the 60 m conditions in MR 55 cl. 45–46 (topic 2.2);
- a stair within 40 m of the farthest point on each floor (MR 55 cl. 25), which limits floor-plate depth indirectly.

Footprint is bounded only by the 70% coverage that follows from open space.

---

## 8. How height and storeys are measured

| Purpose | From | To | Clause | Tag |
|---|---|---|---|---|
| Class thresholds (15 m large building, 23 m high-rise) | construction ground level (ระดับพื้นดินที่ก่อสร้าง) | **roof-deck floor** (พื้นดาดฟ้า); gable or hip roof: top of the wall of the top storey | MR 33 cl. 1; MR 55 cl. 1; BMA-O cl. 5(101), 5(110) | [P] |
| 2:1 road rule | road level or construction ground level (MR 55); road level (BMA-O) | **highest part of the building**; gable or hip roof: top of the wall of the top storey | MR 55 cl. 44; BMA-O cl. 5(7), cl. 49 | [P] |
| Boundary setbacks (9 m, 15 m, 23 m bands) | not separately defined; MR 55 cl. 44 para. 2 is the only general height definition | | MR 55 cl. 48, 50 | [P] |
| Riverside overlay | nearest road level | highest part of the building | Chao Phraya ordinance 2542 cl. 4 | [P-img] |

Consequences:

- Parapets, lift overruns and stair heads above the roof deck do not make a building a high-rise, because the class test stops at the roof-deck floor. A building with its roof slab at 22.99 m is not a high-rise. This is why "low-rise, 8 storeys, under 23 m" is a standard product [K for the product convention].
- For the 2:1 rule the test is the highest part, so parapets and rooftop rooms that are part of the building count. Only separate structures that are themselves "buildings" on the roof are excluded (cl. 44 para. 3). Whether a lift machine room is "part of the building" or excluded is not spelled out; count it, to be safe.
- Roof deck (ดาดฟ้า): the topmost floor with no roof over it that people can go up and use.
- Basement (BMA-O cl. 5(14)): a floor more than 1.20 m below ground level.
- Storey count: neither MR 55 nor MR 33 defines how to count storeys. A mezzanine is allowed in a room at least 5 m floor to floor, up to 40% of the room area (MR 55 cl. 22). Whether a mezzanine or a parking level counts as a storey for the "over 2 storeys" and "over 3 storeys" triggers is not stated in the texts I read.
- Minimum floor-to-floor for dwellings: 2.60 m (MR 55 cl. 22), which bounds the number of storeys under 23 m.

---

## 9. EIA triggers

Instrument: Notification of the Ministry of Natural Resources and Environment on projects requiring an EIA, B.E. 2566, dated 20 Dec 2566, Royal Gazette vol. 141 special part 4 ง, 5 Jan 2567, Annex 4. [P-img] https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf

| Item | Project type | Size trigger |
|---|---|---|
| **31** | "อาคารอยู่อาศัยรวมตามกฎหมายว่าด้วยการควบคุมอาคาร" (multi-unit residential under building-control law) | "ที่มีจำนวนห้องชุดหรือห้องพักตั้งแต่ 80 ห้องขึ้นไป หรือมีพื้นที่ใช้สอยตั้งแต่ 4,000 ตารางเมตรขึ้นไป" (**80 or more units or rooms, or usable area of 4,000 m² or more**) |
| 27 | High-rise or extra-large building, only if (27.1) adjacent to a listed river, the sea, Songkhla Lake or a beach, or adjacent to or inside a national or historical park; (27.2) retail or wholesale; (27.3) private office | height 23 m or more, or total or single-storey floor area 10,000 m² or more |
| 30 | Hotel or resort | 80 rooms or more, or 4,000 m² usable area or more |
| 28 | Land subdivision | 500 plots or more, or over 100 rai |

For a condo the operative test is item 31: **under 80 units and under 4,000 m² usable area avoids an EIA**. Height alone does not trigger an EIA for a purely residential building, unless it sits on the Chao Phraya (item 27.1) or contains enough retail or office to fall under 27.2–27.3. The report is submitted at the building-permit stage.

Not verified: how "usable area" (พื้นที่ใช้สอย) is counted for item 31, in particular whether parking and common areas are included. A draft amendment's explanatory note says that for item 27 corridors, stairs, toilets, lifts and indoor or basement parking are counted; it does not say the same for item 31. The conservative assumption is total floor area of all buildings in the project. Also not verified: which rivers are in Annex 2 (the Chao Phraya is very likely listed), and whether the December 2567 draft amendment was enacted. Draft note: https://www.onep.go.th/wp-content/uploads/2025/01/09075725680124.pdf

---

## 10. Area-specific overlays

List from the ASA index of Bangkok ordinances "กำหนดบริเวณห้ามก่อสร้าง ดัดแปลง ใช้หรือเปลี่ยนการใช้อาคารบางชนิดหรือบางประเภท" (page last updated 15 Jan 2568). https://asa.or.th/bb-zonings/ [S for the list; I read only the three marked]

**Historic conservation**

- Inner Rattanakosin (2528); Outer Rattanakosin (2530); Thonburi bank opposite Rattanakosin (2535, amended 2563); around Wat Arun (2539); areas adjoining Outer Rattanakosin (2542, amended 2565); around Rama VIII Bridge (2547).

**Security of high institutions and specially protected places**

- Around Victory Monument (2522); around Chitralada Palace (2526, amended 2565); around Suan Luang Rama IX (2532, amended 2547, 2559); around the Princess Mother Memorial Park (2538); **both banks of the Chao Phraya (2542)**; around Thawi Watthana Palace (2547); Benjakitti Park and surroundings (2547, amended 2557).
- Repealed March 2566: around the Thailand Cultural Centre.

**Chao Phraya riverside, read in full [P-img]:** within 45 m of the river bank on both sides, in the listed sub-districts from Bang Sue to Rat Burana: 0–3 m only embankments, bridges, fences and the like; over 3 m up to 15 m buildings at most 8 m high, not row buildings, at least 2 m from boundaries or 4 m between buildings; over 15 m up to 45 m buildings at most **16 m** high. Height from nearest road level to the highest part. https://download.asa.or.th/03media/04law/cba/bb/bb42-03.pdf

**Main-road strips (37 ordinances, 2509–2548)**

Si Ayutthaya; Rama III; Ratchadaphisek (five sections: Asok–Vibhavadi, Taksin–Tha Phra, Wong Sawang, Sunthon Kosa–Sukhumvit, Wong Sawang–Khlong Prem); Srinagarindra; Rama IX; Ramkhamhaeng (Sukhaphiban 3); Nawamin; Chaeng Watthana; Seri Thai; Sirindhorn and Borommaratchachonnani; Ram Inthra and Suwinthawong; Rama II; Rom Klao; Kanchanaphisek; Sukhumvit 77 (On Nut); Chalong Krung and Chueam Samphan; Krung Thon Buri; Phetchaburi–Rama IX link; the North–South road; the frontage road of the Ram Inthra–Ekkamai expressway; Naradhiwas Rajanagarindra; the new Bangkok–Chon Buri highway; Phutthamonthon Sai 3; the Kaset–Nawamin road; the Taksin–Phetkasem link; Utthayan; Kanlapaphruek; Ratchaphruek; the Sathu Pradit–Rama III link; Luang Phaeng; the Industrial Ring Road.

**Sample read in full, Ratchadaphisek (Asok–Din Daeng to north of Khlong Sam Sen), 2528 [P-img]:** within **15 m of the road boundary on both sides** no one may build row houses, shophouses, commercial buildings, **large buildings**, theatres, hotels, shopping centres, warehouses or factories. A condo that is a large building therefore needs a 15 m setback on these roads instead of 2–6 m. I did not read the other 36; an academic abstract describes them collectively as 15 m strips along 37 main roads [S], but the prohibited building types may differ road by road. https://download.asa.or.th/03media/04law/cba/bb/bb28.pdf

**Other**

- Retail and wholesale buildings (2548), irrelevant for a pure condo; signs (2567).
- **Suvarnabhumi surroundings:** Ministry of Interior regulation B.E. 2547 prohibiting certain buildings in parts of Lat Krabang and Prawet districts (and Bang Phli), with a BMA ordinance of 2563 carving out two public hospital sites [P for the 2563 ordinance, which confirms the 2547 regulation exists; the 2547 content itself not read].
- **Airport safeguarding:** the Air Navigation Act lets the minister declare air-navigation safety zones near airports; building inside one needs written permission (ss. 58–60 as summarised in search results) [S]. This affects the surroundings and approach paths of Don Mueang and Suvarnabhumi. I did not obtain the zone maps or height surfaces.
- Repealed March 2566 and no longer applicable: the eastern flood-protection area, the Phasi Charoen, Taling Chan and Bang Khun Thian agricultural areas, and the three old residential-zone ordinances. [P]
- Possibly relevant, not checked: height or use controls around the new Parliament at Kiakkai, registered ancient monuments, mass-transit protection zones, highway-department setbacks, and height limits inside the Comprehensive Plan itself. [K]

**Choosing a demo area.** Avoid Phra Nakhon and the old-town fringe, the Thonburi bank opposite it, anything within 45 m of the river, Dusit and the Chitralada surroundings, the Victory Monument ring, the blocks around Benjakitti Park, Suan Luang Rama IX, Lat Krabang and eastern Prawet, the Don Mueang approaches, and plots fronting directly onto any of the 37 listed roads. A plot on a side soi in mid-Sukhumvit, Huai Khwang, Lat Phrao or Phra Khanong, not fronting a listed road, avoids every overlay I identified. Confirm against the ordinance maps once the GIS researcher has them.

---

## 11. Practice notes that are not obvious from the text

1. **"Public road" has two definitions.** MR 55 and MR 33: "ถนนที่เปิดหรือยินยอมให้ประชาชนเข้าไปหรือใช้เป็นทางสัญจรได้ ทั้งนี้ ไม่ว่าจะมีการเรียกเก็บค่าตอบแทนหรือไม่" (a road opened or consented for public passage, whether or not a fee is charged). BMA-O cl. 5(23), 5(31): a public way that vehicles can use, where a public way is "ที่ดินที่ประชาชนมีสิทธิใช้เป็นทางคมนาคมได้ที่ไม่ใช่ทางส่วนบุคคล" (land the public has a right to use for passage that is not a private way). The BMA-O then defines "private way" (cl. 5(30)) as private land used by the public that is no longer than 500 m, or over which the owner asserts ownership by signs, fees or contracts. So a privately owned soi can be a public road under MR 55 and not under the BMA-O. The tool should record road status as an input, not infer it. [P]
2. **Road width means right-of-way.** BMA-O cl. 5(4): เขตทาง is the full width between the land boundaries on both sides, including carriageway, footpaths, planting strips and ditches. MR 33 cl. 2 uses เขตทาง. MR 55 cl. 41 says only "ความกว้าง" of the public road; practice treats it as right-of-way too [K]. [P for the definition]
3. **Width must hold along the whole route.** MR 33 cl. 2 requires the 10 m or 18 m width continuously to the junction with another road of that width. One narrow point fails the test. A hotel on a soi off Wireless Road was ordered cut down to 23 m after measurement showed the road was not over 10 m. [S] BUILT paper cited in 2.3.
4. **Certification of road width.** In practice the applicant obtains a letter from the district office or the BMA Department of Public Works stating the road's status and right-of-way width, and the permit relies on it [K]. I found no source describing the procedure. Width in the field often differs from the cadastral width; treat user-entered width as provisional.
5. **The plot itself must touch the road (Ashton Asoke).** In July 2023 the Supreme Administrative Court upheld revocation of the permits of a 668-unit Asoke condominium whose access ran over land expropriated by the mass-transit authority. The news report I read attributes the reasoning to a legal adviser: expropriated land cannot be handed to a private party for the project, so the site fails MR 33. I did not read the judgment, and the report does not cite the 12 m or 18 m figures. In October 2026 the Council of State issued an opinion (Memorandum 1218/2569) on when expropriated land may serve as private access; the transit authority had not yet acted on it. For the tool: the 12 m frontage must be the applicant's own plot edge on the public road; leased or borrowed access is a red flag. [S] https://www.nationthailand.com/thailand/general/40029765 ; https://www.nationthailand.com/business/corporate/40072754
6. **Designing just under thresholds.** The breakpoints developers work to are: 23.00 m to the roof deck; 10,000 m² (extra-large); 30,000 m² (18 m road); 2,000 m² and 15 m with 1,000 m² (large building); 80 units and 4,000 m² (EIA); 60 m² per unit (per-unit parking); 9 m and 15 m (boundary setbacks). The checklist should show the margin to each.
7. **Basements under the setback.** For a high-rise or extra-large building the 6 m setback applies below ground too (MR 33 cl. 4). For smaller buildings MR 55 cl. 50 speaks of walls with openings and BMA-O cl. 55 of open space around the building; a basement top no more than 1.20 m above ground still counts as open space. [P]
8. **No official English translation located.** I searched for the Department of Public Works and Town & Country Planning translations of MR 55 and MR 33 and did not find them. All English in this report is my own translation.

---

## 12. What I could not verify

1. Whether MR 55 or the BMA-O governs where they differ, as a matter of official ruling. I report the statutory logic and one practitioner source that disagrees with it (A.3).
2. That MR 55 clauses 45–46 (two roads) are applied by BMA officers, and how the part of a corner building beyond 60 m is treated.
3. Whether parking floors are deducted from floor area in the 1-per-120 m² calculation.
4. The content of MR 41 (2537) (file unreadable) and whether any parking amendment after 2555 exists; none is listed in the ASA index.
5. How "usable area" is counted for EIA item 31, the list of rivers in Annex 2, and whether the 2567 draft amendment became law.
6. The content of 36 of the 37 roadside ordinances, and of every overlay other than the Chao Phraya, Ratchadaphisek 2528 and Suvarnabhumi 2563 texts.
7. Air-navigation safety zone boundaries and height surfaces for Don Mueang and Suvarnabhumi.
8. Whether the draft MR 33 amendment (2023) or the BMA green-space ordinance has been enacted. Neither appears in the ASA index, which lists items up to 2569.
9. How storeys are counted (mezzanines, parking levels) for the 2-storey and 3-storey triggers.
10. Whether lift machine rooms and stair heads count toward height under the 2:1 rule.
11. The road-width certification procedure.
12. That parking counts toward FAR in current BMA practice. The texts say so; the zoning researcher should confirm against the plan's full text and the 2569 amendment, of which I read only the opening clauses.
13. All texts were read in ASA-hosted consolidations, not the Royal Gazette or Krisdika.

---

## 13. Rule table

Inputs used below: `plot` polygon; `A_plot` plot area; road `centreline`, `near_boundary`, `far_boundary`, width `W` (right-of-way), `is_public`; building `H_deck` (ground to roof-deck floor), `H_top` (road level to highest part), `storeys`, `GFA` (total floor area, all buildings), `max_floor` (largest single storey), `footprint`; per wall `has_opening`, `storey_level`; `units`, `unit_area[]`; `frontage` (length of plot edge on the road).

| ID | Formula or condition | Inputs | Source clause |
|---|---|---|---|
| CLS-1 | large = GFA > 2,000 or max_floor > 2,000 or (H_deck ≥ 15 and GFA > 1,000) | GFA, max_floor, H_deck | MR 55 cl. 1; BMA-O cl. 5(101) |
| CLS-2 | highrise = H_deck ≥ 23.00 | H_deck | MR 33 cl. 1; BMA-O cl. 5(110) |
| CLS-3 | xlarge = GFA ≥ 10,000 or max_floor ≥ 10,000 (per building) | GFA, max_floor | MR 33 cl. 1; BMA-O cl. 5(102) |
| RD-1 | W < 6: dist(building_line, centreline) ≥ 3 | W, centreline | MR 55 cl. 41 para. 1; BMA-O cl. 50 para. 1 |
| RD-2 | (storeys > 2 or H > 8 or large) and W < 10: dist(building_line, centreline) ≥ 6 | W, centreline, storeys, H | MR 55 cl. 41(1); BMA-O cl. 50(1) |
| RD-3 | same building, 10 ≤ W ≤ 20: dist(building_line, near_boundary) ≥ W/10 | W, near_boundary | MR 55 cl. 41(2); BMA-O cl. 50(2) |
| RD-4 | same building, W > 20: dist(building_line, near_boundary) ≥ 2 | W, near_boundary | MR 55 cl. 41(3); BMA-O cl. 50(3) |
| RD-5 | highrise or xlarge: dist(outermost_extent incl. basement, public road) ≥ 6.00 | near_boundary, building extent | MR 33 cl. 4 |
| RD-6 | corner of public roads (3–8 m wide in BMA-O; ≥ 3 m in MR 55), angle < 135°: 4 m chamfer, no structure inside | corner geometry, W | MR 55 cl. 5; BMA-O cl. 51 |
| RD-7 | public waterway width < 10: setback ≥ 3; ≥ 10: ≥ 6; lake or sea: ≥ 12 | waterway boundary, width | MR 55 cl. 42 |
| HT-1 | for every point P: H_top(P) ≤ 2 × perp_dist(P, far_boundary of nearest public road) | far_boundary, H_top | MR 55 cl. 44; BMA-O cl. 49 |
| HT-2 | through plot, roads ≤ 60 m apart, building ≤ 60 m wide along wider road: use wider road in HT-1 | both roads, building width | MR 55 cl. 45 |
| HT-3 | corner plot: use wider road in HT-1; length along narrower road ≤ 60 m | both roads, building length | MR 55 cl. 46 |
| HT-4 | on or within 100 m of a public road ≥ 80 m wide, with access ≥ 12 m: use widest road in HT-1 | distance to wide road, access width | BMA-O cl. 49 para. 2 |
| BD-1 | not highrise/xlarge, wall with opening or balcony: H ≤ 9 → ≥ 2 m; 9 < H < 23 → ≥ 3 m from boundary | H, has_opening, boundary | MR 55 cl. 50 |
| BD-2 | opening or balcony edge on storey ≤ 2 or ≤ 9 m: ≥ 2 m; storey ≥ 3 or > 9 m: ≥ 3 m | storey_level, has_opening | BMA-O cl. 54 |
| BD-3 | blank wall: ≥ 0.50 m; on boundary only if H ≤ 15 and neighbour consents; 1.80 m blank parapet | H, has_opening, consent | MR 55 cl. 50 para. 2 |
| BD-4 | clear space all round: H ≤ 15 → ≥ 1 m; H > 15 → ≥ 2 m; not shared between buildings | H | BMA-O cl. 55 |
| BD-5 | highrise or xlarge: outermost extent incl. basement ≥ 6.00 m from others' land | plot boundary, extent | MR 33 cl. 4 |
| BD-6 | highrise or xlarge: uncovered carriageway ≥ 6.00 m all round the building | site layout | MR 33 cl. 3 |
| BD-7 | parking-building wall < 3 m from boundary or other building: fire wall, no openings | wall distance | BMA-O cl. 96 |
| ACC-1 | highrise or xlarge, GFA ≤ 30,000: frontage ≥ 12 on public road with W ≥ 10, continuous to another public road ≥ 10 | frontage, W along route | MR 33 cl. 2 para. 1 |
| ACC-2 | highrise or xlarge, GFA > 30,000: as ACC-1 with 18 | frontage, W along route | MR 33 cl. 2 para. 2 |
| ACC-3 | plot width ≥ 12 continuously from frontage to building, kept clear | plot geometry | MR 33 cl. 2 para. 3 |
| ACC-4 | > 3 storeys and not on a public way: front open space ≥ 12 m (6 m if ≤ 3 storeys), continuous for ≥ 1/6 of perimeter, linked by ≥ 6 m internal road | perimeter, site layout | BMA-O cl. 52(6) |
| ACC-5 | "on a public way" only if façade line facing it > 1/8 of perimeter and ≤ 20 m from it | perimeter, façade, distance | BMA-O cl. 53 |
| ACC-6 | ≥ 15 parking spaces: entrance joins a public way ≥ 6 m continuing to a wider one | W of access road | BMA-O cl. 90 |
| FAR-1 | highrise or xlarge: GFA of all buildings ÷ A_plot ≤ 10 | GFA, A_plot | MR 33 cl. 5 |
| OS-1 | open_space ≥ 0.30 × A_plot (residential) | open_space, A_plot | BMA-O cl. 52(1); MR 33 cl. 6(1) |
| OS-2 | open_space ≥ 0.30 × max_floor | open_space, max_floor | MR 55 cl. 33(1) |
| OS-3 | open space = uncovered area, including tops of structures ≤ 1.20 m above ground | section heights | MR 55 cl. 1; MR 33 cl. 1; BMA-O cl. 5(36) |
| OS-4 | open_space ≥ max(OS-1, zoning OSR × GFA) | OSR from zoning | Comprehensive Plan 2556 zone clauses |
| PK-1 | N ≥ count(unit_area ≥ 60) | unit_area[] | BMA-O cl. 83(3), 84(3); MR 7 cl. 2(3), 3(1)(ค) |
| PK-2 | large: N ≥ max(PK-1 plus other uses, ceil(GFA / 120)) | GFA, uses | BMA-O cl. 84(16), 85; MR 7 cl. 3(1)(ซ) |
| PK-3 | stall ≥ 2.40 × 5.00 (perpendicular); aisle ≥ 6.00 | layout | BMA-O cl. 86, 88 |
| PK-4 | parking floor area counts in GFA for FAR-1 and zoning FAR | GFA breakdown | MR 33 cl. 1 (floor-area definition); Comprehensive Plan 2556 cl. 4, cl. 54 |
| SEP-1 | same plot, both under 23 m: distance per the table in 7.1 (1 m to 6 m) | H of each, has_opening of each | MR 55 cl. 48 (MR 61) |
| UNIT-1 | each dwelling unit ≥ 20 m²; storey height ≥ 2.60 m | unit_area[], floor heights | MR 55 cl. 19, 22 |
| EIA-1 | EIA required if units ≥ 80 or usable area ≥ 4,000 m² | units, usable area | MNRE Notification 2566, Annex 4 item 31 |
| EIA-2 | EIA required if (highrise or xlarge) and adjacent to listed river, or retail, or private office | location, uses | same, item 27 |
| OV-1 | within 45 m of the Chao Phraya bank: 0–3 m no building; 3–15 m H ≤ 8; 15–45 m H ≤ 16 | distance to river bank | BMA ordinance 2542 (Chao Phraya) cl. 4 |
| OV-2 | large building within 15 m of the boundary of a listed main road: not permitted (verified for Ratchadaphisek 2528 only) | distance to listed road | roadside ordinances, e.g. 2528 cl. 3 |

---

## 14. Source list

Primary texts (ASA-hosted copies of Gazette texts):

- Building Control Act, consolidated: https://download.asa.or.th/03media/04law/cba/cba22-upd60.pdf
- MR 55 consolidated to MR 68: https://download.asa.or.th/03media/04law/cba/mr/mr43-55-upd68(bm).pdf
- MR 33 consolidated to MR 69: https://download.asa.or.th/03media/04law/cba/mr/mr35-33-upd69.pdf
- BMA Ordinance on Building Control 2544: https://download.asa.or.th/03media/04law/cba/bb/bb44-03.pdf
- MR 7 (2517) consolidated to MR 64: https://download.asa.or.th/03media/04law/cba/mr/mr17-07-upd64.pdf
- MR 41 (2537), not readable: https://download.asa.or.th/03media/04law/cba/mr37-41.pdf
- Chao Phraya ordinance 2542: https://download.asa.or.th/03media/04law/cba/bb/bb42-03.pdf
- Ratchadaphisek ordinance 2528: https://download.asa.or.th/03media/04law/cba/bb/bb28.pdf
- Lat Krabang–Prawet ordinance 2563: https://download.asa.or.th/03media/04law/cba/bb/bb63-02.pdf
- Repeal ordinance 2566: https://download.asa.or.th/03media/04law/cba/bb/bb66.pdf
- Comprehensive Plan 2556: https://download.asa.or.th/03media/04law/cpa/mr56-bma.pdf ; 2569 amending ordinance: https://download.asa.or.th/03media/04law/cpa/bb69-bma.pdf
- EIA notification 2566: https://www.onep.go.th/wp-content/uploads/2024/01/2567-01-05-p240-mnre-announcement.pdf

Indexes and secondary:

- ASA building-control law index: https://asa.or.th/laws-and-regulations/cba/
- ASA index of Bangkok area ordinances: https://asa.or.th/bb-zonings/
- ASA town-planning law index: https://asa.or.th/laws-and-regulations/cpa/
- ONEP notifications page: https://www.onep.go.th/ประกาศกระทรวง/
- ONEP draft EIA amendment note: https://www.onep.go.th/wp-content/uploads/2025/01/09075725680124.pdf
- Cherdsuriya and Tochaiwat, building-height criteria and court cases, BUILT 22(2), 2024: https://ph02.tci-thaijo.org/index.php/BUILT/article/view/255703
- Checkraka article on setbacks: https://www.checkraka.com/house/article/131039
- Thansettakij, BMA ordinance still in use (1 Jul 2026): https://www.thansettakij.com/real-estate/662874
- Thansettakij, draft MR 33 amendment (29 Aug 2023): https://www.thansettakij.com/real-estate/574653
- Nation, Ashton Asoke ruling (28 Jul 2023): https://www.nationthailand.com/thailand/general/40029765
- Nation, Council of State opinion (27 Oct 2026): https://www.nationthailand.com/business/corporate/40072754
- Chulalongkorn thesis record on the 15 m roadside ordinances (seen only as a search-result summary; the page itself did not load): https://cuir.car.chula.ac.th/dspace/handle/123456789/60166
