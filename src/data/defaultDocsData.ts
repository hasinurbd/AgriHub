/* What the docs say until an administrator changes them. Every claim here can be checked in the
   product or in the linked source; plans are named as plans. */
import type { DocsAccess, DocsContent, DocsDocumentState, DocSection, DocSectionGroup, DocText, TeamConfig } from '../types/docs';

const DATE = '2026-12-24T00:00:00.000+06:00';

export const DEFAULT_DOCS_ACCESS: DocsAccess = {
  mode: 'closed',
  start: '',
  end: '',
  hours: 24,
  startedAt: '',
  title: '',
  titleBn: '',
  message: '',
  messageBn: '',
  updatedAt: DATE,
  updatedBy: ''
};

export const DEFAULT_TEAM_CONFIG: TeamConfig = {
  name: 'The AgriHub team',
  line: 'Four people, one for each part of the work.',
  lineBn: 'চারজন মানুষ, প্রত্যেকের কাজের জায়গা আলাদা।',
  members: [
    {
      id: 'tm-1',
      fullName: 'Hasinur Rahman',
      role: 'Founder & Lead Full-Stack Architect',
      roleBn: 'প্রতিষ্ঠাতা ও প্রধান ফুল-স্ট্যাক আর্কিটেক্ট',
      email: 'hasinur@agrihub.bd',
      avatarUrl: '/photos/team-lead.webp',
      bio: 'System design, the PHP and MySQL server, deployment, and the engine that sends saved changes.',
      bioBn: 'সিস্টেমের নকশা, পিএইচপি ও মাইএসকিউএল সার্ভার, ডিপ্লয়মেন্ট এবং জমা পরিবর্তন পাঠানোর ব্যবস্থা।'
    },
    {
      id: 'tm-2',
      fullName: 'Nusrat Jahan',
      role: 'Head of Product & Cold-Chain Operations',
      roleBn: 'পণ্য ও কোল্ড-চেইন কার্যক্রম প্রধান',
      email: 'nusrat@agrihub.bd',
      avatarUrl: '/photos/team-product.webp',
      bio: 'How buying and selling works, how producers join, and how the hubs handle a load.',
      bioBn: 'কেনাবেচার নিয়ম, উৎপাদকদের যোগ দেওয়া এবং হাবে মাল সামলানোর পদ্ধতি।'
    },
    {
      id: 'tm-3',
      fullName: 'Tahmidul Karim',
      role: 'Senior Frontend & Offline Systems Engineer',
      roleBn: 'সিনিয়র ফ্রন্টএন্ড ও অফলাইন সিস্টেম প্রকৌশলী',
      email: 'tahmid@agrihub.bd',
      avatarUrl: '/photos/team-systems.webp',
      bio: 'The interface in English and Bangla, invoices, and the screen that settles two edits to one record.',
      bioBn: 'ইংরেজি ও বাংলা ইন্টারফেস, ইনভয়েস এবং একই রেকর্ডের দুই সম্পাদনা মেটানোর পর্দা।'
    },
    {
      id: 'tm-4',
      fullName: 'Farhana Tasnim',
      role: 'AI & Supply-Chain Intelligence Engineer',
      roleBn: 'এআই ও সরবরাহ-শৃঙ্খল প্রকৌশলী',
      email: 'farhana@agrihub.bd',
      avatarUrl: '/photos/team-data.webp',
      bio: 'The assistant, what it is allowed to say, and the warnings when a load runs warm.',
      bioBn: 'সহকারী, সেটি কী বলতে পারবে, আর মাল গরম হলে সতর্কবার্তা।'
    }
  ]
};

type Words = [title: string, summary: string, body: string, diagram?: string];
const words = ([title, summary, body, diagram = '']: Words): DocText => ({ title, summary, body: body.trim(), diagram: diagram.trim() });
const section = (group: DocSectionGroup, slug: string, en: Words, bn: Words): DocSection => ({
  id: slug,
  slug,
  group,
  visible: true,
  en: words(en),
  bn: words(bn),
  updatedAt: DATE
});

export const DEFAULT_DOCS_SECTIONS: DocSection[] = [
  section(
    'pitch',
    'problem',
    [
      'Fresh food is lost on the way to market',
      'Farmers, buyers and truck owners each keep their own notes, and nobody can see the whole trip.',
      `
Bangladesh counted [16.8 million farm households](https://www.thedailystar.net/business/economy/news/bbs-unveils-results-agriculture-census-last-3206691) in its 2019 agriculture census. Agriculture employed about [44% of people in work](https://www.theglobaleconomy.com/Bangladesh/Employment_in_agriculture/) in 2025.

Much of what they grow never reaches a plate. A study by the FAO puts losses after harvest at [17 to 32% for fruit and vegetables](https://www.thedailystar.net/business/news/post-harvest-losses-eat-21m-tonnes-food-year-cpd-3998016), with mango losing the most.

Part of that loss is a record-keeping problem:

- The weight and price agreed on the phone are written down in three different places.
- The temperature in the truck is known to the driver and to nobody else.
- When a load arrives short or warm, there is nothing to look back at.
- Where the signal drops, software that needs the internet stops working.
`
    ],
    [
      'বাজারে যাওয়ার পথেই নষ্ট হয় তাজা খাবার',
      'কৃষক, ক্রেতা ও ট্রাকমালিক আলাদা আলাদা হিসাব রাখেন; পুরো যাত্রাটা কেউ দেখতে পান না।',
      `
২০১৯ সালের কৃষিশুমারিতে বাংলাদেশে [১ কোটি ৬৮ লাখ কৃষক পরিবার](https://www.thedailystar.net/business/economy/news/bbs-unveils-results-agriculture-census-last-3206691) গণনা করা হয়। ২০২৫ সালে কর্মজীবী মানুষের প্রায় [৪৪%](https://www.theglobaleconomy.com/Bangladesh/Employment_in_agriculture/) কৃষিতে কাজ করেছেন।

তাঁদের ফলানো অনেক কিছুই খাবার টেবিলে পৌঁছায় না। এফএওর এক গবেষণায় ফসল তোলার পর [ফল ও সবজির ১৭ থেকে ৩২%](https://www.thedailystar.net/business/news/post-harvest-losses-eat-21m-tonnes-food-year-cpd-3998016) নষ্ট হওয়ার কথা বলা হয়েছে; সবচেয়ে বেশি নষ্ট হয় আম।

ক্ষতির একটা অংশ আসলে হিসাব রাখার সমস্যা:

- ফোনে ঠিক হওয়া ওজন ও দাম তিন জায়গায় তিনভাবে লেখা থাকে।
- ট্রাকের ভেতরের তাপমাত্রা শুধু চালক জানেন।
- মাল কম বা গরম অবস্থায় পৌঁছালে ফিরে দেখার মতো কিছু থাকে না।
- সংকেত চলে গেলে ইন্টারনেট-নির্ভর সফটওয়্যার থেমে যায়।
`
    ]
  ),
  section(
    'pitch',
    'product',
    [
      'One record from the field to the buyer',
      'AgriHub gives every harvest lot a single record that the farmer, the buyer, the truck and the office all read and add to.',
      `
- **The farmer** posts a lot: weight, price, harvest date, and the temperature it should be kept at.
- **The buyer** finds it in the [marketplace](/marketplace), sees the full cost before ordering, and gets an invoice.
- **The transport partner** takes the load, writes down each stop and the temperature there.
- **The office** sees orders, stock, trucks and warnings on one screen.

Anyone holding the code can [follow the shipment](/track). Every page works in English and Bangla, and prices are in taka.

### What is on this site now

{{figures}}

The site opens with sample records so each screen can be tried. They are not real trades.
`
    ],
    [
      'মাঠ থেকে ক্রেতা পর্যন্ত একটিই রেকর্ড',
      'প্রতিটি ফসলের লটের জন্য AgriHub একটি রেকর্ড রাখে; কৃষক, ক্রেতা, পরিবহন ও অফিস সবাই সেটিই দেখেন, সেখানেই লেখেন।',
      `
- **কৃষক** লট দেন: ওজন, দাম, তোলার তারিখ, আর কত তাপমাত্রায় রাখতে হবে।
- **ক্রেতা** [বাজারে](/marketplace) সেটি খুঁজে পান, অর্ডারের আগেই পুরো খরচ দেখেন, ইনভয়েস পান।
- **পরিবহন সহযোগী** মাল নেন, প্রতিটি থামার জায়গা ও সেখানকার তাপমাত্রা লেখেন।
- **অফিস** এক পর্দায় অর্ডার, মজুত, ট্রাক ও সতর্কবার্তা দেখে।

কোড থাকলে যে কেউ [চালানের খোঁজ](/track) নিতে পারেন। প্রতিটি পাতা ইংরেজি ও বাংলায় চলে, দাম টাকায়।

### এখন এই সাইটে যা আছে

{{figures}}

সব পর্দা যেন দেখে নেওয়া যায়, তাই সাইটটি নমুনা রেকর্ড দিয়ে শুরু হয়। এগুলো আসল কেনাবেচা নয়।
`
    ]
  ),
  section(
    'pitch',
    'one-lot',
    [
      'Follow one lot',
      'The quickest way to understand AgriHub is to follow the sample tomatoes from Bogura to Dhaka.',
      `
Short of time? The [one-minute demo](/demo) plays the same trip.

1. Open the [marketplace](/marketplace/BATCH-2026-VEG-105) at Bogura Red Tomatoes, batch \`BATCH-2026-VEG-105\`.
2. Add a quantity to the cart. Delivery, discount and VAT are worked out as you type.
3. [Track](/track/TRK-COLD-2026-8812) the shipment \`TRK-COLD-2026-8812\`. FreshBasket ordered 650 kg, and the load should stay at 11°C.
4. Sign in with a sample account to see the same record as the farmer, the buyer or the transport partner. The [sign-in page](/login) lists them and fills in the form for you.
`
    ],
    [
      'একটি লটের সঙ্গে চলুন',
      'AgriHub বোঝার সবচেয়ে সহজ উপায় হলো বগুড়া থেকে ঢাকা পর্যন্ত নমুনা টমেটোর যাত্রাটা দেখা।',
      `
সময় কম? [এক মিনিটের ডেমোতে](/demo) একই যাত্রা দেখুন।

1. [বাজারে](/marketplace/BATCH-2026-VEG-105) বগুড়ার লাল টমেটো খুলুন, ব্যাচ \`BATCH-2026-VEG-105\`।
2. কার্টে পরিমাণ দিন। লেখার সঙ্গে সঙ্গে ডেলিভারি, ছাড় ও ভ্যাট হিসাব হয়।
3. \`TRK-COLD-2026-8812\` চালানটির [খোঁজ নিন](/track/TRK-COLD-2026-8812)। FreshBasket ৬৫০ কেজি অর্ডার করেছে, মাল ১১°C-এ থাকার কথা।
4. নমুনা অ্যাকাউন্টে ঢুকে একই রেকর্ড কৃষক, ক্রেতা বা পরিবহন সহযোগীর চোখে দেখুন। অ্যাকাউন্টগুলো [সাইন-ইন পাতায়](/login) আছে, বেছে নিলে ফর্ম নিজে থেকে পূরণ হয়।
`
    ]
  ),
  section(
    'pitch',
    'cost',
    [
      'What an order costs',
      'The buyer sees the whole price before ordering. AgriHub takes no commission in this version.',
      `
| Part | How it is worked out |
| :--- | :--- |
| Produce | Quantity times the farmer's price |
| Delivery inside Dhaka | BDT 450 |
| Delivery elsewhere | BDT 850 |
| Free delivery | When the produce comes to BDT 100,000 or more |
| VAT | 5%, after any discount |

The farmer's price is shown as the farmer set it. How AgriHub itself will earn is not settled, so no fee is built in.

An order records how the buyer will pay: mobile wallet, bank transfer or cash on delivery. **No payment company is connected yet**, so money moves outside the site and the office marks the order paid.
`
    ],
    [
      'একটি অর্ডারে কত খরচ',
      'অর্ডারের আগেই ক্রেতা পুরো দাম দেখেন। এই সংস্করণে AgriHub কোনো কমিশন নেয় না।',
      `
| অংশ | কীভাবে হিসাব হয় |
| :--- | :--- |
| পণ্য | পরিমাণ গুণ কৃষকের দাম |
| ঢাকার ভেতরে ডেলিভারি | ৳ ৪৫০ |
| অন্য জায়গায় ডেলিভারি | ৳ ৮৫০ |
| বিনা খরচে ডেলিভারি | পণ্যের দাম ৳ ১,০০,০০০ বা বেশি হলে |
| ভ্যাট | ছাড় বাদ দিয়ে ৫% |

কৃষক যে দাম দেন, সেটিই দেখানো হয়। AgriHub নিজে কীভাবে আয় করবে তা ঠিক হয়নি, তাই কোনো ফি যোগ করা নেই।

ক্রেতা কীভাবে টাকা দেবেন তা অর্ডারে লেখা থাকে: মোবাইল ওয়ালেট, ব্যাংক বা পণ্য পেয়ে নগদ। **এখনও কোনো পেমেন্ট প্রতিষ্ঠান যুক্ত নেই**, তাই টাকা সাইটের বাইরে লেনদেন হয় এবং অফিস অর্ডারটি পরিশোধিত বলে চিহ্নিত করে।
`
    ]
  ),
  section(
    'pitch',
    'next',
    [
      'What is not built yet',
      'These are plans. None of them works today, and none has a date.',
      `
- **Payment inside the site.** Mobile wallet or card payment, held until the buyer confirms delivery.
- **Temperature from the truck.** Readings are typed in at each stop today. A sensor would send them by itself.
- **Messages by SMS.** Many farmers read a text message sooner than a web page.
- **An app that opens with no signal at all.** Records already stay on the device, but the page itself has to load first.
`
    ],
    [
      'যা এখনও তৈরি হয়নি',
      'এগুলো পরিকল্পনা। আজ কোনোটিই চালু নয়, কোনো তারিখও ঠিক হয়নি।',
      `
- **সাইটের ভেতরেই পেমেন্ট।** মোবাইল ওয়ালেট বা কার্ড; ক্রেতা পণ্য বুঝে পাওয়া পর্যন্ত টাকা জমা থাকবে।
- **ট্রাক থেকে সরাসরি তাপমাত্রা।** এখন প্রতিটি থামার জায়গায় হাতে লেখা হয়। সেন্সর থাকলে নিজেই পাঠাবে।
- **এসএমএসে খবর।** অনেক কৃষক ওয়েবপাতার আগে মেসেজ পড়েন।
- **একেবারে সংকেত ছাড়াও খোলে এমন অ্যাপ।** রেকর্ড এখনই ডিভাইসে থাকে, তবে পাতাটি আগে লোড হতে হয়।
`
    ]
  ),
  section('pitch', 'team', ['Who builds it', 'Write to the person whose part you are asking about.', '{{team}}'], ['যাঁরা তৈরি করেন', 'যে অংশ নিয়ে জানতে চান, তাঁকে লিখুন।', '{{team}}']),

  section(
    'technical',
    'parts',
    [
      'The parts',
      'The website runs by itself. A PHP and MySQL server can be added when several people need to share the same records.',
      `
Without the server, every record stays in the browser that made it. That is how the public site runs. With the server set, the same screens send their changes to it and read the shared records back.

Choose a box to read what it does.
`,
      `
flowchart
  person["Farmer, buyer, transport, office"] --> site["Website in the browser"]
  site --> store["Records on this device"]
  store -.->|when a server is set| php["PHP server"]
  php --> db["MySQL"]
  site -->|a question| ask["Assistant endpoint"]
  ask -.->|when a key is set| ai["Language model"]
  %% person: Four kinds of account. Each one sees its own workspace.
  %% site: React and TypeScript. Reads and writes the records on the device first, so screens answer at once.
  %% store: IndexedDB, the database built into every current browser. Holds lots, orders, shipments, members and the list of changes waiting to be sent.
  %% php: Optional. Checks who is asking, checks stock and prices again, then saves. Address given in VITE_API_BASE_URL.
  %% db: Optional, with the PHP server. The tables are in database/schema.sql.
  %% ask: A small Node function at /api/chat. It keeps the key away from the browser and limits how often one visitor may ask.
  %% ai: Optional. Without a key the assistant answers from its own rules and the lots on the site.
`
    ],
    [
      'কী কী অংশ আছে',
      'ওয়েবসাইট একাই চলে। কয়েকজন মিলে একই রেকর্ড ব্যবহার করতে চাইলে পিএইচপি ও মাইএসকিউএল সার্ভার যোগ করা যায়।',
      `
সার্ভার না থাকলে প্রতিটি রেকর্ড সেই ব্রাউজারেই থাকে যেখানে সেটি তৈরি। উন্মুক্ত সাইটটি এভাবেই চলে। সার্ভার দেওয়া থাকলে একই পর্দা থেকে পরিবর্তন সেখানে যায়, আর সবার রেকর্ড ফিরে আসে।

কোন অংশ কী করে জানতে ঘরটি বেছে নিন।
`,
      `
flowchart
  person["কৃষক, ক্রেতা, পরিবহন, অফিস"] --> site["ব্রাউজারে ওয়েবসাইট"]
  site --> store["এই ডিভাইসের রেকর্ড"]
  store -.->|সার্ভার থাকলে| php["পিএইচপি সার্ভার"]
  php --> db["মাইএসকিউএল"]
  site -->|প্রশ্ন| ask["সহকারীর ঠিকানা"]
  ask -.->|কী থাকলে| ai["ভাষা মডেল"]
  %% person: চার ধরনের অ্যাকাউন্ট। প্রত্যেকের কাজের জায়গা আলাদা।
  %% site: React ও TypeScript দিয়ে তৈরি। আগে ডিভাইসের রেকর্ড পড়ে ও লেখে, তাই পর্দা সঙ্গে সঙ্গে সাড়া দেয়।
  %% store: IndexedDB, সব আধুনিক ব্রাউজারে থাকা ডেটাবেস। লট, অর্ডার, চালান, সদস্য ও পাঠানোর অপেক্ষায় থাকা পরিবর্তন এখানে থাকে।
  %% php: ঐচ্ছিক। কে চাইছে দেখে, মজুত ও দাম আবার মিলিয়ে তারপর সংরক্ষণ করে। ঠিকানা থাকে VITE_API_BASE_URL-এ।
  %% db: ঐচ্ছিক, পিএইচপি সার্ভারের সঙ্গে। টেবিলগুলো database/schema.sql ফাইলে।
  %% ask: /api/chat ঠিকানায় ছোট একটি Node ফাংশন। কী ব্রাউজারে যেতে দেয় না, একজন কতবার প্রশ্ন করতে পারবেন তাও ঠিক করে।
  %% ai: ঐচ্ছিক। কী না থাকলে সহকারী নিজের নিয়ম ও সাইটের লট দেখে উত্তর দেয়।
`
    ]
  ),
  section(
    'technical',
    'order-path',
    [
      'How an order moves',
      'An order can only take the next allowed step. The website and the PHP server follow the same rules.',
      `
Placing an order takes the quantity out of the lot. Cancelling puts it back. An order cannot be cancelled once the truck has left.

A shipment moves the order with it: when the truck leaves, the order becomes *shipped*, and when the load is handed over, *delivered* and *paid*.
`,
      `
flowchart
  placed["Placed"] --> confirmed["Confirmed"]
  confirmed --> packing["Being packed"]
  packing --> shipped["On the road"]
  shipped --> delivered["Delivered"]
  placed -.-> cancelled["Cancelled"]
  confirmed -.-> cancelled
  packing -.-> cancelled
  %% placed: The quantity leaves the lot at once, so two buyers cannot order the same tomatoes.
  %% confirmed: The farmer or the office has agreed to supply it.
  %% packing: The load is being graded, packed and cooled. A shipment is made with a truck and a target temperature.
  %% shipped: The transport partner adds each stop and its temperature. A load that runs too warm shows a warning.
  %% delivered: The last step. The order is marked paid.
  %% cancelled: The quantity goes back to the lot. Not possible after the truck has left.
`
    ],
    [
      'অর্ডার কীভাবে এগোয়',
      'অর্ডার শুধু অনুমোদিত পরের ধাপেই যেতে পারে। ওয়েবসাইট ও পিএইচপি সার্ভার একই নিয়ম মানে।',
      `
অর্ডার দিলেই লট থেকে সেই পরিমাণ কমে যায়। বাতিল করলে ফিরে আসে। ট্রাক ছেড়ে গেলে আর বাতিল করা যায় না।

চালানের সঙ্গে অর্ডারও এগোয়: ট্রাক ছাড়লে অর্ডার *পথে*, আর মাল বুঝিয়ে দিলে *পৌঁছেছে* ও *পরিশোধিত*।
`,
      `
flowchart
  placed["অর্ডার দেওয়া হয়েছে"] --> confirmed["নিশ্চিত"]
  confirmed --> packing["প্যাক হচ্ছে"]
  packing --> shipped["পথে"]
  shipped --> delivered["পৌঁছেছে"]
  placed -.-> cancelled["বাতিল"]
  confirmed -.-> cancelled
  packing -.-> cancelled
  %% placed: সঙ্গে সঙ্গে লট থেকে পরিমাণ কমে, তাই দুই ক্রেতা একই টমেটো অর্ডার করতে পারেন না।
  %% confirmed: কৃষক বা অফিস মাল দিতে রাজি হয়েছেন।
  %% packing: বাছাই, প্যাকিং ও ঠান্ডা করা চলছে। ট্রাক ও নির্ধারিত তাপমাত্রা দিয়ে চালান তৈরি হয়।
  %% shipped: পরিবহন সহযোগী প্রতিটি থামার জায়গা ও তাপমাত্রা লেখেন। মাল বেশি গরম হলে সতর্কবার্তা দেখায়।
  %% delivered: শেষ ধাপ। অর্ডার পরিশোধিত বলে চিহ্নিত হয়।
  %% cancelled: পরিমাণ লটে ফিরে যায়। ট্রাক ছাড়ার পর আর সম্ভব নয়।
`
    ]
  ),
  section(
    'technical',
    'saving',
    [
      'Saving without a signal',
      'A change is saved on the device first and sent to the server when there is one to reach.',
      `
Each waiting change carries its own key. If the same change arrives twice, the server answers with the first result and does not save it again.

When a record was changed here and on the server since the last visit, neither side is overwritten. The office sees both versions and picks one, or for lots and categories combines them field by field.
`,
      `
flowchart
  change["Someone saves a change"] --> device["Saved on the device"]
  device --> list["Added to the waiting list"]
  list --> reach{"Server reachable?"}
  reach -->|yes| same{"Changed there too?"}
  reach -->|no| wait["Waits, screen keeps working"]
  same -->|no| sent["Sent and marked saved"]
  same -->|yes| choose["The office chooses"]
  %% change: A new lot, a new price, an order step, a temperature.
  %% device: The screen shows the new value straight away.
  %% list: Only when a server is set. Several edits to the same record are joined into one.
  %% wait: Tried again when the connection returns.
  %% same: The time of the last change on the server is compared with the copy on the device.
  %% choose: Keep this one, keep the server's, or combine.
`
    ],
    [
      'সংকেত ছাড়াই সংরক্ষণ',
      'পরিবর্তন আগে ডিভাইসে থাকে, সার্ভার পাওয়া গেলে পরে পাঠানো হয়।',
      `
অপেক্ষায় থাকা প্রতিটি পরিবর্তনের আলাদা চাবি আছে। একই পরিবর্তন দুবার পৌঁছালে সার্ভার প্রথম ফলটিই জানায়, আবার সংরক্ষণ করে না।

শেষবার দেখার পর একই রেকর্ড এখানে ও সার্ভারে দুই জায়গায় বদলালে কোনোটিই মুছে যায় না। অফিস দুটিই দেখে একটি বেছে নেয়; লট ও ক্যাটাগরি হলে ঘর ধরে ধরে মেলানোও যায়।
`,
      `
flowchart
  change["কেউ পরিবর্তন করলেন"] --> device["ডিভাইসে রাখা হলো"]
  device --> list["অপেক্ষার তালিকায় গেল"]
  list --> reach{"সার্ভার পাওয়া যায়?"}
  reach -->|হ্যাঁ| same{"সেখানেও বদলেছে?"}
  reach -->|না| wait["অপেক্ষা, পর্দা চলতে থাকে"]
  same -->|না| sent["পাঠানো হলো"]
  same -->|হ্যাঁ| choose["অফিস বেছে নেয়"]
  %% change: নতুন লট, নতুন দাম, অর্ডারের ধাপ বা তাপমাত্রা।
  %% device: পর্দায় সঙ্গে সঙ্গে নতুন মান দেখা যায়।
  %% list: শুধু সার্ভার দেওয়া থাকলে। একই রেকর্ডের কয়েকটি সম্পাদনা একসঙ্গে জুড়ে যায়।
  %% wait: সংযোগ ফিরলে আবার চেষ্টা হয়।
  %% same: সার্ভারে শেষ বদলের সময় ডিভাইসের কপির সঙ্গে মেলানো হয়।
  %% choose: এটি রাখা, সার্ভারেরটি রাখা, অথবা মেলানো।
`
    ]
  ),
  section(
    'technical',
    'tools',
    [
      'What it is made with',
      'Common, well-documented tools, so another developer can take over.',
      `
| Part | Tools |
| :--- | :--- |
| Pages | React 19, TypeScript, Vite, Tailwind CSS, React Router |
| Movement | Motion, and SVG maps and charts drawn from the records |
| Records on the device | IndexedDB through Dexie |
| Invoices and files | jsPDF, html-to-image, CSV |
| Assistant endpoint | A Node function, with Google's Gen AI library |
| Optional server | PHP 8 and MySQL 8, with no framework |
| Checks | TypeScript, Vitest, Playwright |
`
    ],
    [
      'যা দিয়ে তৈরি',
      'প্রচলিত ও ভালোভাবে নথিবদ্ধ টুল, যাতে অন্য ডেভেলপারও দায়িত্ব নিতে পারেন।',
      `
| অংশ | টুল |
| :--- | :--- |
| পাতা | React 19, TypeScript, Vite, Tailwind CSS, React Router |
| নড়াচড়া | Motion, আর রেকর্ড থেকে আঁকা SVG |
| ডিভাইসের রেকর্ড | Dexie দিয়ে IndexedDB |
| ইনভয়েস ও ফাইল | jsPDF, html-to-image, CSV |
| সহকারীর ঠিকানা | Node ফাংশন, Google-এর Gen AI লাইব্রেরি |
| ঐচ্ছিক সার্ভার | PHP 8 ও MySQL 8, কোনো ফ্রেমওয়ার্ক ছাড়া |
| পরীক্ষা | TypeScript, Vitest, Playwright |
`
    ]
  ),
  section(
    'technical',
    'endpoints',
    [
      'Server addresses',
      'The first two run with the website. The rest belong to the optional PHP server.',
      `
| Address | Who may call it | What it does |
| :--- | :--- | :--- |
| \`/api/chat\` | Anyone, with a limit | Answers a question to the assistant |
| \`/api/health\` | Anyone | Says the site is up |
| \`/auth/login.php\`, \`register.php\`, \`logout.php\`, \`me.php\` | Anyone | Accounts and sessions |
| \`/auth/reset_password.php\` | Anyone, with a limit | Sets a new password |
| \`/products/index.php\`, \`categories.php\` | Anyone | Reads lots and categories |
| \`/auth/profile.php\` | Signed in | Changes your own details. A new email, trade licence or NID number needs your password |
| \`/products/create.php\`, \`update.php\` | Verified farmer, office | Posts a lot, or changes one of your own |
| \`/orders/create.php\` | Buyer, office | Places an order |
| \`/orders/index.php\` | Signed in | Lists the orders you are part of |
| \`/orders/update_status.php\` | Buyer, verified farmer or transport, office | Moves or cancels an order |
| \`/logistics/track.php\` | Anyone with the tracking or order number; the buyer with the invoice number | Shows one shipment |
| \`/logistics/create.php\` | Verified transport or farmer, office | Puts an order on a truck. Farmers only for orders with their goods |
| \`/logistics/carriers.php\` | Verified farmer, office | Lists the verified transport partners |
| \`/logistics/index.php\` | Signed in | Lists the shipments you are part of |
| \`/logistics/update.php\` | Verified transport, office | Moves a shipment, adds stops and temperatures |
| \`/logistics/last_stop.php\` | Office | Corrects or removes the newest stop of a shipment |
| \`/inquiries/create.php\` | Anyone, with a limit | Receives the contact form |
| \`/admin/*.php\`, \`/inquiries/index.php\` | Office | Members, lots, categories, history, enquiries |

Every answer is JSON with \`success\`, \`message\` and \`data\`. A request that changes something must be JSON and must come from an allowed website. Send \`X-Idempotency-Key\` to make a repeated request safe. A farmer or transport partner the office has not verified yet gets 403 with the code \`unverified\`. A page may send \`X-Agrihub-Member\` with its member's number: if another account has signed in since, the answer is 401 with the code \`other_account\`. Once a lot has orders, its name, unit and batch number stay as they are.
`
    ],
    [
      'সার্ভারের ঠিকানা',
      'প্রথম দুটি ওয়েবসাইটের সঙ্গেই চলে। বাকিগুলো ঐচ্ছিক পিএইচপি সার্ভারের।',
      `
| ঠিকানা | কে ব্যবহার করতে পারেন | কাজ |
| :--- | :--- | :--- |
| \`/api/chat\` | যে কেউ, সীমিত হারে | সহকারীর কাছে প্রশ্নের উত্তর |
| \`/api/health\` | যে কেউ | সাইট চালু আছে কি না |
| \`/auth/login.php\`, \`register.php\`, \`logout.php\`, \`me.php\` | যে কেউ | অ্যাকাউন্ট ও সেশন |
| \`/auth/reset_password.php\` | যে কেউ, সীমিত হারে | নতুন পাসওয়ার্ড |
| \`/products/index.php\`, \`categories.php\` | যে কেউ | লট ও ক্যাটাগরি দেখা |
| \`/auth/profile.php\` | সাইন ইন করা | নিজের তথ্য বদলানো। ইমেইল, ট্রেড লাইসেন্স বা এনআইডি নম্বর বদলাতে পাসওয়ার্ড লাগে |
| \`/products/create.php\`, \`update.php\` | যাচাই করা কৃষক, অফিস | লট দেওয়া, বা নিজের লট বদলানো |
| \`/orders/create.php\` | ক্রেতা, অফিস | অর্ডার দেওয়া |
| \`/orders/index.php\` | সাইন ইন করা | নিজের সঙ্গে যুক্ত অর্ডার দেখা |
| \`/orders/update_status.php\` | ক্রেতা, যাচাই করা কৃষক বা পরিবহন, অফিস | অর্ডার এগোনো বা বাতিল |
| \`/logistics/track.php\` | ট্র্যাকিং কোড বা অর্ডার নম্বর জানা যে কেউ; ইনভয়েস নম্বর দিয়ে শুধু ক্রেতা | একটি চালান দেখা |
| \`/logistics/create.php\` | যাচাই করা পরিবহন বা কৃষক, অফিস | অর্ডার ট্রাকে তোলা। কৃষক শুধু নিজের পণ্যের অর্ডারে |
| \`/logistics/carriers.php\` | যাচাই করা কৃষক, অফিস | যাচাই করা পরিবহন সহযোগীদের তালিকা |
| \`/logistics/index.php\` | সাইন ইন করা | নিজের সঙ্গে যুক্ত চালান দেখা |
| \`/logistics/update.php\` | যাচাই করা পরিবহন, অফিস | চালান এগোনো, থামার জায়গা ও তাপমাত্রা লেখা |
| \`/logistics/last_stop.php\` | অফিস | চালানের সবশেষ থামার জায়গা ঠিক করা বা মুছে ফেলা |
| \`/inquiries/create.php\` | যে কেউ, সীমিত হারে | যোগাযোগের বার্তা নেওয়া |
| \`/admin/*.php\`, \`/inquiries/index.php\` | অফিস | সদস্য, লট, ক্যাটাগরি, ইতিহাস, জিজ্ঞাসা |

সব উত্তর JSON, তাতে \`success\`, \`message\` ও \`data\` থাকে। কিছু বদলানোর অনুরোধ JSON হতে হবে এবং অনুমোদিত ওয়েবসাইট থেকে আসতে হবে। একই অনুরোধ দুবার গেলেও যেন ক্ষতি না হয়, সে জন্য \`X-Idempotency-Key\` পাঠান। অফিস এখনও যাচাই করেনি এমন কৃষক বা পরিবহন সহযোগী 403 পান, সঙ্গে \`unverified\` কোড। পাতা \`X-Agrihub-Member\` দিয়ে সদস্যের নম্বর পাঠাতে পারে: এর মধ্যে অন্য অ্যাকাউন্ট সাইন ইন করলে উত্তর আসে 401, কোড \`other_account\`। লটে অর্ডার এলে তার নাম, একক ও ব্যাচ নম্বর আর বদলায় না।
`
    ]
  ),
  section(
    'technical',
    'assistant',
    [
      'The assistant',
      'It answers from the lots on the site and a fixed set of rules. A language model can be added for open questions.',
      `
- Questions about prices, stock, temperature, delivery cost, tracking and accounts are answered in the browser. Nothing is sent anywhere.
- With a key set on the server, open questions go to a language model together with a short list of the matching lots. Its answers are marked as written by AI.
- It cannot place, change or cancel an order, and it says so.
- One visitor may ask ten questions a minute.
- It answers in the language of the question, English or Bangla.
`
    ],
    [
      'সহকারী',
      'সাইটের লট আর নির্দিষ্ট কিছু নিয়ম থেকে উত্তর দেয়। খোলা প্রশ্নের জন্য ভাষা মডেল যোগ করা যায়।',
      `
- দাম, মজুত, তাপমাত্রা, ডেলিভারি খরচ, ট্র্যাকিং ও অ্যাকাউন্টের প্রশ্নের উত্তর ব্রাউজারেই তৈরি হয়। কোথাও কিছু পাঠানো হয় না।
- সার্ভারে কী দেওয়া থাকলে খোলা প্রশ্ন ভাষা মডেলে যায়, সঙ্গে মিলে যাওয়া লটের ছোট তালিকা। সেই উত্তরে এআই-এর লেখা বলে চিহ্ন থাকে।
- এটি অর্ডার দিতে, বদলাতে বা বাতিল করতে পারে না, আর সেটি বলেও দেয়।
- একজন মিনিটে দশটি প্রশ্ন করতে পারেন।
- যে ভাষায় প্রশ্ন, সেই ভাষায় উত্তর: ইংরেজি বা বাংলা।
`
    ]
  ),

  section(
    'operations',
    'accounts',
    [
      'Accounts and safety',
      'Each account sees its own workspace. The server checks every request again and does not trust the page.',
      `
| Account | Can do |
| :--- | :--- |
| Farmer | Post lots, change price and stock, confirm or cancel new orders for their own produce, book a truck |
| Buyer | Order, download invoices, follow deliveries |
| Transport partner | Take loads, add stops and temperatures, confirm delivery |
| Office | All records, members, enquiries, reports and these docs |

- On the server, the office verifies new farmers and transport partners before they can trade. Changing the trade licence or NID number means a new check.
- Transport partners see what is waiting, how much and between which districts. The buyer's name and address appear once the load is theirs.
- Passwords are stored as hashes, never as text. They need at least eight characters.
- The server limits sign-in attempts, contact messages and password resets.
- Prices and stock sent by the browser are ignored; the server works them out again.
- The website sends a content security policy, so scripts from other places do not run.

**Without the PHP server, accounts live only in one browser.** That is fine for trying AgriHub. Do not keep real trades that way.
`
    ],
    [
      'অ্যাকাউন্ট ও নিরাপত্তা',
      'প্রতিটি অ্যাকাউন্টের কাজের জায়গা আলাদা। সার্ভার পাতার কথায় ভরসা না করে প্রতিটি অনুরোধ আবার যাচাই করে।',
      `
| অ্যাকাউন্ট | যা করতে পারেন |
| :--- | :--- |
| কৃষক | লট দেওয়া, দাম ও মজুত বদলানো, নিজের পণ্যের নতুন অর্ডার নিশ্চিত বা বাতিল করা, ট্রাক বুক করা |
| ক্রেতা | অর্ডার, ইনভয়েস নামানো, ডেলিভারির খোঁজ |
| পরিবহন সহযোগী | মাল নেওয়া, থামার জায়গা ও তাপমাত্রা লেখা, পৌঁছানো নিশ্চিত করা |
| অফিস | সব রেকর্ড, সদস্য, জিজ্ঞাসা, প্রতিবেদন ও এই ডকুমেন্টেশন |

- সার্ভারে নতুন কৃষক ও পরিবহন সহযোগী কেনাবেচা শুরু করার আগে অফিস তাঁদের যাচাই করে। ট্রেড লাইসেন্স বা এনআইডি নম্বর বদলালে আবার যাচাই লাগে।
- কী মাল, কতটা আর কোন জেলা থেকে কোথায় যাবে, পরিবহন সহযোগী আগে শুধু এটুকু দেখেন। মাল নেওয়ার পর ক্রেতার নাম ও ঠিকানা দেখা যায়।
- পাসওয়ার্ড লেখা আকারে নয়, হ্যাশ হিসেবে থাকে। কমপক্ষে আট অক্ষর লাগে।
- সাইন-ইনের চেষ্টা, যোগাযোগের বার্তা ও পাসওয়ার্ড বদলের সংখ্যা সার্ভার সীমিত রাখে।
- ব্রাউজারের পাঠানো দাম ও মজুত নেওয়া হয় না; সার্ভার নিজে আবার হিসাব করে।
- ওয়েবসাইট কনটেন্ট সিকিউরিটি পলিসি পাঠায়, তাই অন্য জায়গার স্ক্রিপ্ট চলে না।

**পিএইচপি সার্ভার না থাকলে অ্যাকাউন্ট থাকে শুধু একটি ব্রাউজারে।** AgriHub দেখে নেওয়ার জন্য এটুকু যথেষ্ট। আসল কেনাবেচার হিসাব এভাবে রাখবেন না।
`
    ]
  ),
  section(
    'operations',
    'setup',
    [
      'Running it',
      'The website needs Node only. Everything else is optional.',
      `
\`\`\`bash
npm install
npm run dev        # http://localhost:3000
npm run build      # makes dist/
npm start          # serves dist/ and the assistant endpoint
\`\`\`

| Setting | What it turns on |
| :--- | :--- |
| \`GEMINI_API_KEY\` | Open questions to the assistant. Server only; never sent to the browser. |
| \`VITE_API_BASE_URL\` | The PHP server. Without it, records stay in the browser. |
| \`VITE_ENABLE_DEMO_MODE\` | Set to \`false\` to switch the sample accounts off. |
| \`PORT\` | The port of \`npm run dev\` and \`npm start\`. |

For the PHP server: create the tables from \`database/schema.sql\`, set the \`DB_*\` values and \`CORS_ALLOWED_ORIGINS\`, and point \`VITE_API_BASE_URL\` at the \`api\` folder. The README has the full list.
`
    ],
    [
      'চালানোর নিয়ম',
      'ওয়েবসাইট চালাতে শুধু Node লাগে। বাকি সব ঐচ্ছিক।',
      `
\`\`\`bash
npm install
npm run dev        # http://localhost:3000
npm run build
npm start
\`\`\`

| সেটিং | কী চালু করে |
| :--- | :--- |
| \`GEMINI_API_KEY\` | সহকারীর কাছে খোলা প্রশ্ন। শুধু সার্ভারে থাকে, ব্রাউজারে যায় না। |
| \`VITE_API_BASE_URL\` | পিএইচপি সার্ভার। না থাকলে রেকর্ড ব্রাউজারেই থাকে। |
| \`VITE_ENABLE_DEMO_MODE\` | \`false\` দিলে নমুনা অ্যাকাউন্ট বন্ধ হয়। |
| \`PORT\` | \`npm run dev\` ও \`npm start\`-এর পোর্ট। |

পিএইচপি সার্ভারের জন্য: \`database/schema.sql\` থেকে টেবিল বানান, \`DB_*\` ও \`CORS_ALLOWED_ORIGINS\` দিন, আর \`VITE_API_BASE_URL\`-এ \`api\` ফোল্ডারের ঠিকানা দিন। পুরো তালিকা README-তে।
`
    ]
  ),
  section(
    'operations',
    'releases',
    [
      'Releases',
      'What changed, newest first.',
      `
- **2.5** The console opens only with the team's own administrator account. The sample administrator is gone.
- **2.4** The [demo](/demo) is in 3D: a country you can turn, a field, a shop and a truck whose door opens. A **Flat map** button is there for slower devices, and every part of the front page can now be tried out.
- **2.3** The [demo](/demo) is now the front page: a live map of the country, one order you play by scrolling, and a truck you can drag along the road.
- **2.2** A one-minute [demo](/demo) you can play. Sample accounts fill in the sign-in form instead of signing in at once. Lots past their sell-by date can no longer be ordered, and only buyers can order.
- **2.1** A shorter home page with search, real crop photos, and the original colours and typeface again.
- **2.0** New design, a page for every lot, live maps on tracking, a rebuilt office console, and stricter rules on the PHP server.
- **1.3** These docs, with visiting hours and versions.
- **1.2** Records on the device, the waiting list, and the screen that settles two edits.
- **1.1** English and Bangla, cart and checkout, PDF invoices, the assistant.
- **1.0** The first PHP and MySQL version, with separate workspaces and shipment tracking.
`
    ],
    [
      'সংস্করণ',
      'কী বদলেছে, নতুনটি আগে।',
      `
- **২.৫** কনসোল শুধু দলের নিজের অ্যাডমিন অ্যাকাউন্টে খোলে। নমুনা অ্যাডমিন আর নেই।
- **২.৪** [ডেমো](/demo) এখন ত্রিমাত্রিক: ঘোরানো যায় এমন দেশ, খেত, দোকান আর দরজা খোলে এমন ট্রাক। ধীর ডিভাইসের জন্য আছে **সমতল মানচিত্র** বোতাম, আর প্রথম পাতার প্রতিটি অংশ নিজে চালিয়ে দেখা যায়।
- **২.৩** [ডেমো](/demo) এখন প্রথম পাতাতেই: দেশের জীবন্ত মানচিত্র, স্ক্রল করে চালানো একটি অর্ডার, আর রাস্তা ধরে টেনে নেওয়ার মতো ট্রাক।
- **২.২** এক মিনিটের [ডেমো](/demo), নিজে চালিয়ে দেখা যায়। নমুনা অ্যাকাউন্ট এখন ফর্ম পূরণ করে, নিজে থেকে সাইন ইন করে না। বিক্রির তারিখ পেরোনো লট আর অর্ডার করা যায় না, আর অর্ডার দিতে পারেন শুধু ক্রেতা।
- **২.১** ছোট হোম পাতা, খোঁজার ঘর, ফসলের আসল ছবি, আর আগের রং ও হরফ।
- **২.০** নতুন নকশা, হোম পাতার গল্প, প্রতিটি লটের আলাদা পাতা, ট্র্যাকিংয়ে সরাসরি মানচিত্র, নতুন অফিস কনসোল এবং পিএইচপি সার্ভারে কড়া নিয়ম।
- **১.৩** এই ডকুমেন্টেশন, দেখার সময়সূচি ও সংস্করণসহ।
- **১.২** ডিভাইসে রেকর্ড, অপেক্ষার তালিকা এবং দুই সম্পাদনা মেটানোর পর্দা।
- **১.১** ইংরেজি ও বাংলা, কার্ট ও চেকআউট, পিডিএফ ইনভয়েস, সহকারী।
- **১.০** প্রথম পিএইচপি ও মাইএসকিউএল সংস্করণ, আলাদা কাজের জায়গা ও চালান ট্র্যাকিংসহ।
`
    ]
  )
];

export const DEFAULT_DOCS_CONTENT: DocsContent = { sections: DEFAULT_DOCS_SECTIONS, team: DEFAULT_TEAM_CONFIG };

export function defaultDocsState(): DocsDocumentState {
  const content = structuredClone(DEFAULT_DOCS_CONTENT);
  const first = { ...structuredClone(content), number: 1, label: 'As delivered', author: 'AgriHub', publishedAt: DATE };
  return { id: 'primary_v3', access: { ...DEFAULT_DOCS_ACCESS }, draft: content, published: first, versions: [first], savedAt: DATE };
}
