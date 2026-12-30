# LPU Campus Life

**खेलने के लिए `Play LPU.html` को Chrome या Edge में खोलें।** यह React ऐप का ऑफ़लाइन बिल्ड है। Windows पर `Play LPU 3D.cmd` से इसे Edge में भी खोल सकते हैं। अलग ब्राउज़र या प्रोफ़ाइल में आपकी सेव की हुई प्रगति अलग हो सकती है।

WebGL 2 उपलब्ध होने पर गेम GPU से चलता है। इसके बिना Software 3D उसी सीन, मॉडल और कैमरे को CPU पर रेंडर करता है। इस मोड में रिज़ॉल्यूशन, दूर तक दिखने वाली चीज़ें और लाइटिंग सीमित हैं। भारी सीन में फ़्रेम रेट कम हो सकता है।

## फ़ोटो मिलान

[Compare LPU.html](Compare%20LPU.html) में नौ जगहों की असली तस्वीरें और नए 3D रेंडर साथ देखें। इस फ़ाइल के साथ `review` फ़ोल्डर रखें। फ़ोटो केवल समीक्षा के लिए हैं। गेम में तस्वीरें या वीडियो शामिल नहीं हैं।

गेम ऊँचाई से ओपन एयर थिएटर दिखाता है। चलना शुरू करने पर कैमरा खिलाड़ी के पीछे आता है। **F** दबाकर कैमरा एंगल चुनें। **Esc** या क्लिक से वापस खेलें। अंदर का व्यू चुनने पर खिलाड़ी उस कमरे में जाता है। **P** से थिएटर के शुरुआती दृश्य पर लौटें।

## गाड़ी और रोशनी के effects

गेम शाम 17:00 बजे शुरू होता है।

- **ज़मीन:** मिट्टी, घास, सड़क और फ़र्श पर दानेदार बनावट और normal map।
- **टायर:** मिट्टी और घास पर tread वाले निशान बनते हैं। पक्की सड़क पर निशान सिर्फ़ drift या तेज़ ब्रेक पर।
- **धूल:** हर पहिए से धूल उड़ती है, मिट्टी पर सबसे ज़्यादा। पक्की सड़क पर drift करने से धुआँ।
- **गाड़ी:** springs वाला suspension और फिसलन। मिट्टी पर पकड़ कम, सड़क पर ज़्यादा।
- **रोशनी:** HDR आसमान, शाम की तिरछी धूप, नरम परछाइयाँ, ambient occlusion, headlight beam।
- **पानी:** नहर और बारिश के गड्ढों में परछाईं दिखती है। गड्ढे सजावट के लिए हैं, असली नक्शे का हिस्सा नहीं। उन्हें हटाने के लिए `src/map.js` की `puddles` सूची खाली करें।
- **रफ़्तार:** motion blur, चौड़ा होता कैमरा और colour grade।

गेम में एक ही ग्राफ़िक्स सेटअप है। WebGL 2 पर आउटपुट 3840×2160 तक है। 120 FPS का लक्ष्य पाने के लिए गेम अंदर का रेंडर रिज़ॉल्यूशन अपने आप बदलता है। **F2** से असली FPS, रेंडर रिज़ॉल्यूशन और आउटपुट देखें। 120 FPS की गारंटी नहीं है।

**Esc → Character** से Arjun Sethi या Meera Kaur चुनें। **T** से साथी के साथ बदलें।

बाहर **V → Campus sprint** से स्पोर्ट्स कार रेस शुरू करें। गाड़ी चलते ही टाइमर शुरू होगा। मिनीमैप पर रास्ता देखकर नौ गेट क्रम से पार करें। सबसे अच्छा समय इसी ब्राउज़र में सेव होगा।

## पहली बार खेलें

- थिएटर से थोड़ा आगे चलकर **E** से ओपन माइक खेलें। दिखाई देने वाली कुंजियाँ क्रम से दबाएँ।
- **M** से नक्शा खोलें। किसी नाम या पिन पर क्लिक करें। **Track** से दिशा देखें या **Travel** से वहाँ पहुँचें। दरवाज़े के पास **E** से अंदर जाएँ। कमरे में **E** से गतिविधि और **Esc** से बाहर निकलें।
- **V** से साइकिल, ई-कार्ट या एम्बुलेंस चुनें। रुककर **E** से उतरें। सड़क से बाहर रफ़्तार जल्दी घटेगी। गेट पर पैदल जाएँ और **E** से आईडी स्कैन करें।
- **Uni Hospital** में पिकअप मिशन शुरू करें। Uni Mall के निशान के पास ब्रेक लगाएँ और **E** दबाएँ। अस्पताल लौटकर यही करें। वाहन छोड़ने या फ़ास्ट ट्रैवल करने पर मिशन खत्म हो जाता है।
- **Indoor Stadium** में **E** से तैरना शुरू करें और **W** से दूसरी तरफ़ जाएँ। **Basketball Court** में **E** से शूटिंग शुरू करें। संकेत हरा होने पर **Space** या **E** दबाएँ।
- **Block 34** में फ़िज़िक्स क्विज़ खेलें। **DSW** में क्लब चुनें। **Uni Mall** से हुडी बदलें। हॉस्टल में आराम करने से सुबह हो जाती है।
- ऊपर XP पर क्लिक करके अपनी उपलब्धियाँ देखें। XP, उपलब्धियाँ, कपड़े और क्लब इसी ब्राउज़र के स्थानीय स्टोरेज में सेव होते हैं। गेम दोबारा थिएटर से शुरू होता है।

| कुंजी | काम |
| --- | --- |
| W / S | आगे / पीछे |
| A / D | बाएँ / दाएँ मुड़ें |
| माउस ड्रैग | कैमरा घुमाएँ |
| Shift | दौड़ें |
| Space | कूदें या ब्रेक लगाएँ |
| Shift + A / D | गाड़ी drift करें |
| L | headlight चालू या बंद |
| C / R | कैमरा बदलें / सीधा करें |
| H | एम्बुलेंस का सायरन |
| Esc | वापस जाएँ या पॉज़ मेन्यू में समय बदलें |

## संस्करण और सीमाएँ

यह स्वतंत्र सिंगल-प्लेयर प्रोटोटाइप है। इसमें 56 जगहें हैं। सड़कें और इमारतें OpenStreetMap से ली गई हैं। जो हिस्से वहाँ नहीं थे, वे सैटेलाइट तस्वीर देखकर हाथ से बनाए गए हैं। ये बातें अनुमानित हैं:

- Girls Hostel के असली नंबर पक्के नहीं हो पाए, इसलिए नाम A, B, C, D रखे हैं।
- कुछ इमारतों के नाम, ऊँचाई और दरवाज़ों की जगह अनुमानित हैं।
- Boys Studio और Girls Studio तस्वीर में निर्माणाधीन दिखते हैं, पर गेम में पूरे बने हैं।
- पूर्व का खेल मैदान OpenStreetMap की कैंपस सीमा के बाहर है, फिर भी शामिल है।

वास्तविक कैंपस में रास्ता ढूँढने के लिए यह नक्शा इस्तेमाल न करें।

थिएटर का मॉडल आधिकारिक गैलरी के बिना लोगो वाले दृश्य पर आधारित है। सभी इमारतों के लिए फ़ोटो उपलब्ध नहीं थीं। कई ब्लॉकों में एक जैसी कक्षा और हॉस्टलों में एक जैसा कमरा है। इमारत में प्रवेश पर अलग कमरे का दृश्य खुलता है। भौतिकी में गति, घर्षण, ब्रेक, मोड़, टक्कर और गुरुत्व शामिल हैं। सस्पेंशन और drift सरल मॉडल हैं, असली वाहन की इंजीनियरिंग नहीं। सभी मंज़िलें और फ़ोटोरियल स्कैन शामिल नहीं हैं।

## संदर्भ

- [LPU की आधिकारिक गैलरी](https://www.lpu.in/about-lpu/infrastructure.php), [ब्रोशर के पृष्ठ 4](https://www.lpu.in/lpu-assets/download/program-search/Commerce.pdf#page=4) और [हॉस्टल ब्रोशर](https://www.lpu.in/lpu-assets/download/hostel-brochure.pdf) के बाहरी और अंदरूनी दृश्य।
- [Student services](https://www.lpu.in/student-services/) पर एम्बेड किए गए [पहले वीडियो](https://www.youtube.com/watch?v=GtBisgNf9oQ) और [दूसरे वीडियो](https://www.youtube.com/watch?v=eeWxTKaEeqo) के प्रीव्यू फ़्रेम देखे गए।
- [LPU information brochure](https://www.lpu.in/lpu-assets/download/prospectus/information-brochur-part-a.pdf#page=35) और [DSW](https://happenings.lpu.in/5-reasons-active-member-dsw/) से सुविधाओं और गतिविधियों की जानकारी मिली।
- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) के [कैंपस नक्शे](https://www.openstreetmap.org/#map=16/31.2536/75.7031) से सड़कें और इमारतों की बाहरी सीमाएँ ली गई हैं। `src/osm-map.json` इसी डेटा से बना है और [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) के तहत उपलब्ध है। स्थानीय निर्देशांक में x पूर्व की ओर और z दक्षिण की ओर बढ़ते हैं। x = (longitude − 75.6965) × 95000, z = (31.264 − latitude) × 111111।
- हाथ से बनाया गया डेटा (कौन सी सड़क दिखानी है, उसकी चौड़ाई और सतह, घास, पार्किंग, शेड, पेड़, नाम) `src/map.js` में है। इसे बनाने में Esri World Imagery की सैटेलाइट तस्वीर देखी गई। वह तस्वीर गेम में शामिल नहीं है।
- जगहों के नाम Google Maps के स्क्रीनशॉट से मिलाए गए।
- इमारतों का रूप देखने के लिए इन वीडियो के फ़्रेम देखे गए: [1](https://www.youtube.com/watch?v=yPw1_XtgLsE), [2](https://www.youtube.com/watch?v=ysyRg_ji_KI), [3](https://www.youtube.com/watch?v=eQVnBvZ4_AQ), [4](https://www.youtube.com/watch?v=uxv6fu8angU), [5](https://www.youtube.com/watch?v=PsG-1EWmtRw), [6](https://www.youtube.com/watch?v=ld_QqIsn_ao), [7](https://www.youtube.com/watch?v=GPRVlA6jIHI)।

## Development

Run `npm ci` and `npm run dev` for the React app at http://127.0.0.1:5173. Run `npm run build` to generate the site in `public/` and the standalone `Play LPU.html`. Edit the source files under `src/`. The generated HTML is overwritten on every build.

React owns the HUD, menus, map interaction and loading screen in `App.jsx` and `Hud.jsx`. The simulation publishes snapshots through `interface.js`. Three.js scene objects and physics stay outside the React render cycle. Add `?cpu=1` to test the software rasterizer.

Run `npx playwright-core install chromium` if the matching Chromium is missing. Use `npm test` for simulation checks, `npm run test:ui` for the React walkthrough without WebGL and `node smoke.mjs --gpu` for a WebGL browser. Set `GAME_BROWSER=chrome` to use installed Chrome. The camera settings in `views.json` are shared with the game. Run `node inspect.mjs` to regenerate comparison renders in `review`.

Poly Haven CC0 assets include [Brick Wall 02](https://polyhaven.com/a/brick_wall_02), [Grey Tiles](https://polyhaven.com/a/grey_tiles), [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) and [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky). The HTML includes notices for Three.js, Inter and Barlow Condensed.
