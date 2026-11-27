# Pitch Deck: VaniLedger

**Purpose:** Wispr Flow Hackathon, Round 2 evaluation (investor-style deck, judged on the written words).
**Audience:** Hackathon judges. **Duration:** 5 minutes. **Key ask:** advance VaniLedger to the finale and back a 10-distributor pilot.

Numbers in brackets refer to the Sources slide (slide 14). Every figure was checked against the cited page.

---

## Slide 1: Title
**Headline:** Speak for five seconds after a call, and your order book updates itself.
**Visual:** App home screen in a phone frame: ₹ to collect, today's dispatches, decisions waiting.
**Speaker notes:** VaniLedger is a voice-first order and follow-up copilot for Indian wholesalers, distributors and contractors. It turns a Hinglish voice note or a WhatsApp message into a confirmed order, a dispatch task and a payment reminder.

## Slide 2: Problem
**Headline:** India's traders sell over calls and WhatsApp, and keep track in their heads.
**Body:**
- 97% of surveyed MSMEs use WhatsApp to run their business [2]
- 71% say a smartphone is their main business device [3]
- Orders arrive as voice notes and photos, then get retyped by hand [9]
- ₹8.1 lakh crore is stuck in delayed MSME payments [4]
**Visual:** Four stat tiles.
**Speaker notes:** The tools exist, but the order book doesn't. A quantity change on WhatsApp two hours after a call is easy to miss, and payment follow-ups depend on memory. Late payment is a national-scale problem: an estimated ₹8.1 lakh crore is locked up.

## Slide 3: Market voices
**Headline:** Sellers say WhatsApp ordering breaks as soon as volume grows.
**Body:**
- "…breaks down fast once volume goes up…" (seller, Shopify Community) [10]
- Breaking point "between 40 and 60 orders a day" (r/smallbusiness, as summarised by Kyte) [11]
- "…new orders are getting lost amidst this flood of messages" [8]
**Visual:** Three quote cards with source labels.
**Speaker notes:** These are public forum and industry write-ups. Many vendors (VIKMO, Zoho and others) now build for this pain, which is a signal of real demand. Our wedge is voice plus Indian languages, for owners who won't type.

## Slide 4: Why voice
**Headline:** India already talks to the internet, in its own languages.
**Body:**
- 870 million users (98%) went online in Indic languages in 2024 [5]
- 57% of urban users prefer Indic-language content [5]
- 1 in 5 internet users already use voice commands [5]
- WhatsApp carries 7 billion voice messages a day [6]
**Visual:** Bar chart: 886M internet users → 870M Indic → 140M voice.
**Speaker notes:** A merchant taking 30 calls a day won't fill a form. Speaking in Hinglish is the natural interface, and the habit already exists.

## Slide 5: Solution
**Headline:** One tap, five seconds of Hinglish, and the order is ready to confirm.
**Body:**
- Speak naturally: "Ramesh ko 10 box primer Friday tak, 5,000 pending"
- Get back the customer, item, quantity, date and amount, each with a confidence score
- Links to this morning's WhatsApp quote
- Nothing saves until you tap Confirm
**Visual:** Screenshot of the confirmation card with the WhatsApp merge prompt.
**Speaker notes:** Speech becomes text on our own server. Plain code (not an AI chatbot) extracts the fields in under 10 milliseconds.

## Slide 6: Real-world orders
**Headline:** Long lists and new items are understood, not rejected.
**Body:**
- WhatsApp lists and "aur"-joined notes become one multi-item order
- Trade words like katta, bori, peti, gaddi and darjan are read as units
- New items join the catalog automatically once you confirm
**Visual:** Screenshots of the multi-item voice note and the 3-item WhatsApp decision.
**Speaker notes:** The unit list follows India's GST quantity codes, plus the everyday words merchants actually use.

## Slide 7: Trust
**Headline:** When unsure, it asks; when a customer changes an order, it waits for your OK.
**Body:**
- Unclear items show tap-to-choose options with prices
- "30 ki jagah 25" shows as 30 → 25 on the right open order
- Rate questions become a follow-up with the reply ready to send
**Visual:** Screenshots of the change decision and the rate follow-up card.
**Speaker notes:** Silent mistakes destroy trust in money apps. The noisy-audio guard refuses to guess numbers.

## Slide 8: Dependencies
**Headline:** It keeps working even if every paid service disappears.
**Body:**
- Speech-to-text: self-hosted Hinglish model, ~1.2 s per note, optional Sarvam at ₹0.49/min [12][13]
- Understanding: our own rules, no LLM bills
- WhatsApp: Business API webhook, with free wa.me links as fallback
**Visual:** Table: dependency / what we use / if it gets costly or stops.
**Speaker notes:** The Hinglish model cuts error rate from 107% to 39% versus base Whisper on Common Voice [13]. Customer data never leaves our server, which suits India's DPDP Act.

## Slide 9: Market size
**Headline:** 7.28 crore registered MSMEs, and most of them run on a phone.
**Body:**
- TAM: 7.28 crore Udyam-registered MSMEs [1]
- SAM: about 5.2 crore that run their business from a smartphone (71% of TAM) [1][3]
- SOM: 1 lakh paying merchants in 3 years
**Visual:** Nested circles: TAM → SAM → SOM.
**Speaker notes:** The SAM is our estimate, derived as 71% × 7.28 crore. The beachhead is paint, hardware and building-material distributors in Tier-1 and Tier-2 cities.

## Slide 10: Business model
**Headline:** ₹299 a month, with speech costing at most ₹75 per merchant.
**Body:**
- Free: 50 voice notes a month; Pro: ₹299/month, unlimited notes
- Worst case on Sarvam: 900 notes ≈ ₹74; self-hosted ≈ ₹0
- 1 lakh merchants ≈ ₹36 crore ARR
**Visual:** Unit-economics bar showing price vs speech cost.
**Speaker notes:** The arithmetic: 30 notes a day × 10 seconds × 30 days ≈ 150 minutes, and 150 × ₹0.49 ≈ ₹74. Pricing is planned, not yet tested.

## Slide 11: Traction
**Headline:** A working prototype that understands Hinglish and 6 languages.
**Body:**
- 42 automated parser tests across English, Hindi, Marathi, Gujarati, Tamil, Kannada
- Order extraction in under 10 ms; speech in ~1.2 s on a laptop CPU
- One-command Docker start, no API keys
**Visual:** Customer profile screenshot with the activity timeline.
**Speaker notes:** This is prototype-stage traction. The next proof point is a pilot with real distributors.

## Slide 12: Go-to-market
**Headline:** Win one trade in one city, then spread through dealer networks.
**Body:**
- Months 0–2: 50 paint and hardware distributors in Indore and Pune, onboarded in person
- Months 2–4: paint-company dealer meets and trade associations
- Built-in growth: every WhatsApp reminder ends "sent via VaniLedger"
**Visual:** Timeline with three milestones.
**Speaker notes:** Distributors bring their retailers. Accountants and Tally partners are the second channel.

## Slide 13: The ask
**Headline:** Advance VaniLedger to the finale, and we will prove it with 10 real distributors.
**Body:**
- Finale build: native Android app with call-log trigger and on-device speech
- Live WhatsApp Business webhook
- Pilot: 10 distributors, measuring week-4 retention and notes per day
**Visual:** Logo with the three asks.
**Speaker notes:** Success means 40%+ week-4 retention, 5+ voice-logged orders a day per merchant, and 70%+ of notes confirmed with no edits.

## Slide 14: Sources
1. KNN India, "Over 7.28 Cr MSMEs Registered On Udyam Portal Since 2020: MoS", 15 Dec 2025. https://knnindia.co.in/news/newsdetails/msme/over-728-cr-msmes-registered-on-udyam-portal-since-2020-mos
2. PayNearby MSME Digital Index 2024 (10,000+ MSMEs), via Entrepreneur India, 26 Jun 2024. https://india.entrepreneur.com/news-and-trends/whatsapp-and-whatsapp-business-dominate-msme-landscape-with/476232
3. PayNearby MSME Digital Index 2025 (10,000 respondents), via Storyboard18, 25 Jun 2025. https://www.storyboard18.com/digital/bharats-digital-backbone-strengthens-73-msmes-report-higher-income-via-smartphones-and-upi-71838.htm
4. Business Today, white paper by Women's Collective Forum & National Law University, 27 Feb 2026. https://www.businesstoday.in/industry/story/rs-81-lakh-crore-stuck-in-dues-msme-growth-hinges-on-dispute-reform-warns-white-paper-518307-2026-02-27
5. IAMAI & Kantar, "Internet in India 2024". https://www.iamai.in/sites/default/files/research/Kantar_%20IAMAI%20report_2024_.pdf
6. TechCrunch, "People are sending 7 billion voice messages on WhatsApp every day", 30 Mar 2022. https://techcrunch.com/2022/03/30/people-are-sending-7-billion-voice-messages-on-whatsapp-every-day
7. TechCrunch (Meta & Bain & Company report), 12 Sep 2024: 65M+ SMBs in India, ~5M sell online. https://techcrunch.com/2024/09/12/whatsapp-brings-meta-verified-customized-messages-to-small-businesses-in-india/
8. Zoho TeamInbox, "Why (just) WhatsApp is insufficient to grow your business", 20 Mar 2025. https://www.zoho.com/teaminbox/articles/why-whatsapp-isnt-enough-for-businesses.html
9. VIKMO, WhatsApp order management for Indian businesses (vendor page), 2026. https://vikmo.app/whatsapp-order-management-software
10. Shopify Community, "Is anyone else managing orders through WhatsApp?", reply by a seller, 11 Aug 2026. https://community.shopify.com/t/is-anyone-else-managing-orders-through-whatsapp-heres-what-were-seeing-from-sellers/664835
11. Kyte, "From WhatsApp to Payment", summarising r/smallbusiness threads (reddit.com/r/smallbusiness/comments/1tb7yyf, /1s53txb). https://www.kyteapp.com/post/from-whatsapp-to-payment
12. Sarvam AI API pricing: speech-to-text ₹0.49/min (pay-as-you-go). https://www.sarvam.ai/api-pricing
13. Oriserve, Whisper-Hindi2Hinglish-Swift model card (Apache-2.0); WER on Common Voice 38.65 vs 106.79 for Whisper Base. https://huggingface.co/Oriserve/Whisper-Hindi2Hinglish-Swift

---

### Quality checklist (pitch-deck-creator)
- [x] Every headline states a takeaway, not a label
- [x] One idea per slide
- [x] Slide bodies are short (3–4 bullets)
- [x] A visual for every slide (app screenshots on slides 1, 5, 6, 7, 11)
- [x] Speaker notes on every slide
- [x] A clear ask on the final content slide (slide 13)
