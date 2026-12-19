/* SafeGuard R5 — Multilingual (English, Telugu, Hindi) + Web Speech TTS */
(() => {
  const LANG_KEY = 'safeguard_lang';
  const VOICE_KEY = 'safeguard_voice';

  const SPEECH_LANG = {
    en: 'en-IN',
    te: 'te-IN',
    hi: 'hi-IN'
  };

  const DICT = {
    en: {
      // Header & Navigation
      brand: 'SafeGuard',
      status_protected: 'Protected',
      status_saver: 'Battery saver',
      status_live: 'Live tracking',
      status_alert: 'ALERT active',
      tab_routes: 'Safe Routes',
      tab_map: 'Safety Map',
      tab_sos: 'SOS',
      menu_profile: '👤 Profile',
      menu_tours: '🧭 Travel routes',
      menu_validation: '📊 Route Validation',
      menu_reports: '⚠️ Community reports',
      menu_moderator: '♟ Moderator Console',
      menu_settings: '⚙️ Settings',
      menu_onboarding: '🎓 Replay Onboarding',
      title_saver: 'Battery saver',
      title_theme: 'Toggle theme',
      title_voice: 'Toggle voice readout',
      title_profile_menu: 'Profile menu',
      title_lang: 'Language',

      // Safe Routes
      ph_from: 'Enter start location',
      ph_to: 'Enter destination',
      btn_me: '📍 Me',
      btn_find_routes: 'Find safe routes',
      btn_finding_routes: 'Finding routes…',
      btn_select_route: 'Select route',
      btn_start: '▶ Start',
      btn_preview: 'Preview',
      btn_listen: '🔊 Listen',
      route_safest: 'Safest',
      route_fastest: 'Fastest',
      route_balanced: 'Balanced',
      route_alternative: 'Alternative',
      lbl_safe: 'Safe',
      lbl_moderate: 'Moderate',
      lbl_risk: 'Risk',
      msg_enter_both: 'Enter both start and destination',
      msg_routes_found: '{count} route(s) found. {best} route safety score is {score}, {min} minutes.',
      msg_using_loc: 'Using your current location',
      msg_loc_denied: 'Location permission denied — showing India map',
      msg_voice_on: 'Voice readout enabled',
      msg_voice_off: 'Voice readout muted',

      // How this score works modal
      score_info_title: 'How this score works',
      score_info_intro: 'Each road segment is scored individually using real OpenStreetMap data, community reports, and estimated arrival time.',
      si_lighting_title: '💡 Street Lighting (L)',
      si_lighting_desc: 'Reads OSM lit=yes (100), lit=no (0), or missing (50, reduces confidence).',
      si_poi_title: '🏪 Open Shops & POIs (P)',
      si_poi_desc: 'Counts shops, restaurants, pharmacies & public places open at your estimated arrival time via opening_hours.',
      si_police_title: '🚓 Police Proximity (Pol)',
      si_police_desc: 'Uses distance from OSM amenity=police stations (closer = higher score).',
      si_hazard_title: '⚠️ Community Hazards (H)',
      si_hazard_desc: 'Uses approved reports weighted by severity, confirmations, distance & time decay (ignores rejected/removed).',
      si_night_title: '🌙 Night (6 PM – 6 AM)',
      si_night_max: 'Max theoretical score: 85',
      si_day_title: '☀️ Day (6 AM – 6 PM)',
      si_day_max: 'Max theoretical score: 80',
      si_green: 'Green (70–100)',
      si_yellow: 'Yellow (40–69)',
      si_red: 'Red (0–39)',
      si_disclaimer: 'Safety scores are estimates based on available geographical data and community reports. They do not guarantee personal safety. Missing geographical information may reduce score confidence.',
      btn_got_it: 'Got it',

      // Safety Map & Live Journey
      zone_safe: 'Safe',
      zone_caution: 'Caution',
      zone_risk: 'Risk',
      place_all: 'All',
      place_police: '🚓 Police',
      place_hospital: '🏥 Hospitals',
      place_fire: '🚒 Fire',
      btn_report_hazard: '⚠️ Report Hazard',
      live_to_dest: 'To Dest',
      live_off_route: 'Off Route',
      live_checkin: 'Check-in',
      live_safe: '✅ Safe',
      live_track: '👁 Track',
      live_call: '📱 Call',
      live_sos: '🚨 SOS',
      live_stop: 'Stop',
      live_demo: 'Demo',
      msg_checkin_ok: 'Checked in safely. Contacts updated.',
      msg_deviation_alert: 'Warning! Route deviation {dist} meters off safe route. Contacts alerted.',
      msg_missed_checkin: 'Missed safety check-in! Alert sent to trusted contacts.',
      msg_arrived_title: '🎉 Arrived Safely!',
      msg_arrived_speak: 'You arrived safely within {dist} meters of {dest}. Trusted contacts notified.',
      msg_journey_started: 'Live journey started on {route} route. Stay safe.',
      msg_journey_stopped: 'Live journey stopped',

      // Check-in & Fake call & Arrived
      checkin_title: '⏰ Safety Check-In',
      checkin_msg: 'Are you safe? Please check in before the timer runs out.',
      btn_im_safe: '✅ I\'m Safe',
      btn_send_sos: '🚨 Send SOS',
      btn_view_tracker: 'View Tracker',
      btn_done: 'Done',

      // SOS View
      sos_hint: 'Press and hold for 3 seconds to send an alert',
      sos_call_112: '📞 Call 112',
      sos_siren: '🔊 Siren',
      sos_stop_siren: '⏹ Stop siren',
      sos_fake_call: '📱 Fake Call',
      sos_contacts_title: 'Trusted contacts',
      sos_auto_notify: 'Auto-notify',
      sos_add_contact: '＋ Add contact',
      sos_sending: 'Sending alert to your trusted contacts…',
      sos_cancel: 'Cancel SOS',
      sos_cancelled: 'SOS cancelled',
      sos_ready_title: '✅ Alert ready',
      sos_share: 'Share',
      sos_sms: 'SMS contacts',
      sos_close: 'I\'m safe — close',
      msg_sos_speak: 'Emergency SOS alert triggered. Ready to notify your trusted contacts.',
      btn_save: 'Save',
      btn_cancel: 'Cancel',

      // Onboarding (5 steps max)
      ob_step_label: 'Step {n} of {total}',
      ob_skip: 'Skip',
      ob_back: '◀ Back',
      ob_next: 'Next ▶',
      ob_finish: 'Get Started',
      ob_listen: '🔊 Listen',
      ob_1_title: 'Welcome to SafeGuard',
      ob_1_desc: 'Choose your preferred language and turn on Voice Readout for hands-free spoken alerts while walking alone.',
      ob_2_title: '1. Find the Safest Route',
      ob_2_desc: 'Search your destination to compare up to 3 routes scored with real street lighting, open shops, police stations, and hazard reports.',
      ob_3_title: '2. Live Journey & Auto-Alerts',
      ob_3_desc: 'Start walking to activate live GPS tracking, periodic check-ins, >200 m route-deviation warnings, and automatic arrival confirmation.',
      ob_4_title: '3. Community Hazard Reports',
      ob_4_desc: 'Report dark streets, harassment spots, or broken roads with photos. Moderator-verified hazards protect everyone on the map.',
      ob_5_title: '4. Instant SOS & Fake Call',
      ob_5_desc: 'Hold the SOS button for 3 seconds to alert trusted contacts, sound a loud siren, call 112, or trigger a realistic Fake Call anytime.',

      // Secondary pages (Profile, Settings, Tours, Track, Reports, Validation, Moderator)
      page_profile: 'Profile',
      page_settings: 'Settings',
      page_tours: 'Tours',
      page_tracker: 'Live Tracker',
      page_reports: 'Community Reports',
      page_validation: 'Route Validation (R2)',
      page_moderator: 'Moderator Console',
      btn_edit: 'Edit',
      btn_sign_in: 'Sign In',
      btn_sign_up: 'Sign Up',
      btn_sign_out: 'Sign Out',
      btn_create_account: 'Create Account',
      set_dark_mode: 'Dark mode',
      set_dark_sub: 'Switch between dark and light appearance',
      set_saver: 'Battery saver',
      set_saver_sub: 'Disable animations to conserve power',
      set_hc: 'High contrast',
      set_hc_sub: 'Boost border and button visibility',
      set_voice: 'Voice readout (Text-to-Speech)',
      set_voice_sub: 'Read route scores and safety alerts aloud',
      set_lang: 'App language',
      set_lang_sub: 'Switch between English, Telugu, and Hindi',
      set_replay_ob: 'Replay onboarding guide',
      set_delete_acc: 'Delete account',
      tours_total: 'Total Tours',
      tours_avg: 'Avg Safety Score',
      tours_clear_all: 'Clear all tours',
      reports_trust: 'My Trust Score',
      reports_today: 'Reports Today',
      reports_submit: 'Submit for moderation',
      reports_use_loc: 'Use my location'
    },

    te: {
      brand: 'సేఫ్‌గార్డ్',
      status_protected: 'రక్షణలో ఉంది',
      status_saver: 'బ్యాటరీ సేవర్',
      status_live: 'లైవ్ ట్రాకింగ్',
      status_alert: 'హెచ్చరిక సక్రియం',
      tab_routes: 'సురక్షిత మార్గాలు',
      tab_map: 'భద్రతా మ్యాప్',
      tab_sos: 'SOS',
      menu_profile: '👤 ప్రొఫైల్',
      menu_tours: '🧭 ప్రయాణ మార్గాలు',
      menu_validation: '📊 మార్గ ధృవీకరణ',
      menu_reports: '⚠️ కమ్యూనిటీ నివేదికలు',
      menu_moderator: '♟ మోడరేటర్ కన్సోల్',
      menu_settings: '⚙️ సెట్టింగ్స్',
      menu_onboarding: '🎓 పరిచయ గైడ్ మళ్ళీ చూడండి',
      title_saver: 'బ్యాటరీ సేవర్',
      title_theme: 'థీమ్ మార్చండి',
      title_voice: 'వాయిస్ రీడౌట్ ఆన్/ఆఫ్',
      title_profile_menu: 'ప్రొఫైల్ మెనూ',
      title_lang: 'భాష',

      ph_from: 'ప్రారంభ స్థలం నమోదు చేయండి',
      ph_to: 'గమ్యస్థానం నమోదు చేయండి',
      btn_me: '📍 నేను',
      btn_find_routes: 'సురక్షిత మార్గాలు వెతకండి',
      btn_finding_routes: 'మార్గాలు వెతుకుతోంది…',
      btn_select_route: 'మార్గాన్ని ఎంచుకోండి',
      btn_start: '▶ ప్రారంభించండి',
      btn_preview: 'ప్రివ్యూ',
      btn_listen: '🔊 వినండి',
      route_safest: 'అత్యంత సురక్షితం',
      route_fastest: 'అత్యంత వేగవంతం',
      route_balanced: 'సమతుల్య మార్గం',
      route_alternative: 'ప్రత్యామ్నాయం',
      lbl_safe: 'సురక్షితం',
      lbl_moderate: 'మధ్యస్థం',
      lbl_risk: 'ప్రమాదం',
      msg_enter_both: 'ప్రారంభ స్థలం మరియు గమ్యస్థానం రెండూ నమోదు చేయండి',
      msg_routes_found: '{count} మార్గాలు కనుగొనబడ్డాయి. {best} మార్గం భద్రతా స్కోర్ {score}, సమయం {min} నిమిషాలు.',
      msg_using_loc: 'మీ ప్రస్తుత స్థానం ఉపయోగించబడుతోంది',
      msg_loc_denied: 'స్థాన అనుమతి నిరాకరించబడింది — భారతదేశ మ్యాప్ చూపిస్తోంది',
      msg_voice_on: 'వాయిస్ రీడౌట్ ఆన్ చేయబడింది',
      msg_voice_off: 'వాయిస్ రీడౌట్ మ్యూట్ చేయబడింది',

      score_info_title: 'ఈ స్కోర్ ఎలా పనిచేస్తుంది',
      score_info_intro: 'ప్రతి రహదారి విభాగానికి ఓపెన్‌స్ట్రీట్‌మ్యాప్ డేటా, కమ్యూనిటీ నివేదికలు మరియు చేరుకునే సమయం ఆధారంగా స్కోర్ ఇవ్వబడుతుంది.',
      si_lighting_title: '💡 వీధి దీపాలు (L)',
      si_lighting_desc: 'OSM lit=yes (100), lit=no (0), లేదా తెలియనివి (50, విశ్వాసం తగ్గుతుంది) చదువుతుంది.',
      si_poi_title: '🏪 తెరిచి ఉన్న దుకాణాలు & ప్రదేశాలు (P)',
      si_poi_desc: 'మీరు చేరుకునే సమయానికి opening_hours ఆధారంగా తెరిచి ఉన్న దుకాణాలు, ఫార్మసీలు, రెస్టారెంట్లను లెక్కిస్తుంది.',
      si_police_title: '🚓 పోలీస్ స్టేషన్ సామీప్యం (Pol)',
      si_police_desc: 'సమీప OSM పోలీస్ స్టేషన్ల దూరం ఆధారంగా స్కోర్ లెక్కిస్తుంది (దగ్గరగా ఉంటే ఎక్కువ స్కోర్).',
      si_hazard_title: '⚠️ కమ్యూనిటీ ప్రమాద నివేదికలు (H)',
      si_hazard_desc: 'ఆమోదించబడిన నివేదికల తీవ్రత, నిర్ధారణలు, దూరం & సమయ క్షయం ఆధారంగా లెక్కిస్తుంది.',
      si_night_title: '🌙 రాత్రి (సాయంత్రం 6 – ఉదయం 6)',
      si_night_max: 'గరిష్ట సిద్ధాంత స్కోర్: 85',
      si_day_title: '☀️ పగలు (ఉదయం 6 – సాయంత్రం 6)',
      si_day_max: 'గరిష్ట సిద్ధాంత స్కోర్: 80',
      si_green: 'ఆకుపచ్చ (70–100)',
      si_yellow: 'పసుపు (40–69)',
      si_red: 'ఎరుపు (0–39)',
      si_disclaimer: 'భద్రతా స్కోర్లు అందుబాటులో ఉన్న భౌగోళిక డేటా మరియు కమ్యూనిటీ నివేదికల ఆధారంగా అంచనాలు మాత్రమే. అవి వ్యక్తిగత భద్రతకు హామీ ఇవ్వవు.',
      btn_got_it: 'అర్థమైంది',

      zone_safe: 'సురక్షితం',
      zone_caution: 'జాగ్రత్త',
      zone_risk: 'ప్రమాదం',
      place_all: 'అన్నీ',
      place_police: '🚓 పోలీస్',
      place_hospital: '🏥 ఆసుపత్రులు',
      place_fire: '🚒 ఫైర్',
      btn_report_hazard: '⚠️ ప్రమాదాన్ని నివేదించండి',
      live_to_dest: 'గమ్యానికి',
      live_off_route: 'దారి మళ్లింపు',
      live_checkin: 'చెక్-ఇన్',
      live_safe: '✅ సురక్షితం',
      live_track: '👁 ట్రాక్',
      live_call: '📱 కాల్',
      live_sos: '🚨 SOS',
      live_stop: 'ఆపండి',
      live_demo: 'డెమో',
      msg_checkin_ok: 'సురక్షితంగా చెక్-ఇన్ చేశారు. కుటుంబ సభ్యులకు తెలియజేయబడింది.',
      msg_deviation_alert: 'హెచ్చరిక! సురక్షిత మార్గం నుండి {dist} మీటర్లు దూరంగా ఉన్నారు. కాంటాక్ట్‌లకు హెచ్చరిక పంపబడింది.',
      msg_missed_checkin: 'భద్రతా చెక్-ఇన్ మిస్ అయ్యారు! మీ నమ్మకమైన కాంటాక్ట్‌లకు హెచ్చరిక పంపబడింది.',
      msg_arrived_title: '🎉 సురక్షితంగా చేరుకున్నారు!',
      msg_arrived_speak: 'మీరు {dest} వద్ద {dist} మీటర్ల దూరంలో సురక్షితంగా చేరుకున్నారు.',
      msg_journey_started: '{route} మార్గంలో లైవ్ ప్రయాణం ప్రారంభమైంది. జాగ్రత్తగా వెళ్ళండి.',
      msg_journey_stopped: 'లైవ్ ప్రయాణం ఆపబడింది',

      checkin_title: '⏰ భద్రతా చెక్-ఇన్',
      checkin_msg: 'మీరు సురక్షితంగా ఉన్నారా? టైమర్ ముగిసేలోపు నిర్ధారించండి.',
      btn_im_safe: '✅ నేను సురక్షితంగా ఉన్నాను',
      btn_send_sos: '🚨 SOS పంపండి',
      btn_view_tracker: 'ట్రాకర్ చూడండి',
      btn_done: 'పూర్తయింది',

      sos_hint: 'హెచ్చరిక పంపడానికి 3 సెకన్ల పాటు నొక్కి పట్టుకోండి',
      sos_call_112: '📞 112కు కాల్ చేయండి',
      sos_siren: '🔊 సైరన్',
      sos_stop_siren: '⏹ సైరన్ ఆపండి',
      sos_fake_call: '📱 ఫేక్ కాల్',
      sos_contacts_title: 'నమ్మకమైన కాంటాక్ట్‌లు',
      sos_auto_notify: 'ఆటో-నోటిఫై',
      sos_add_contact: '＋ కాంటాక్ట్ జోడించండి',
      sos_sending: 'మీ నమ్మకమైన కాంటాక్ట్‌లకు హెచ్చరిక పంపుతోంది…',
      sos_cancel: 'SOS రద్దు చేయండి',
      sos_cancelled: 'SOS రద్దు చేయబడింది',
      sos_ready_title: '✅ హెచ్చరిక సిద్ధంగా ఉంది',
      sos_share: 'షేర్ చేయండి',
      sos_sms: 'SMS పంపండి',
      sos_close: 'నేను సురక్షితంగా ఉన్నాను — మూసివేయండి',
      msg_sos_speak: 'అత్యవసర SOS హెచ్చరిక ప్రారంభించబడింది. మీ కాంటాక్ట్‌లకు పంపడానికి సిద్ధంగా ఉంది.',
      btn_save: 'సేవ్',
      btn_cancel: 'రద్దు',

      ob_step_label: 'దశ {n} / {total}',
      ob_skip: 'దాటవేయి',
      ob_back: '◀ వెనుకకు',
      ob_next: 'తరువాత ▶',
      ob_finish: 'ప్రారంభించండి',
      ob_listen: '🔊 వినండి',
      ob_1_title: 'సేఫ్‌గార్డ్‌కు స్వాగతం',
      ob_1_desc: 'మీ భాషను ఎంచుకోండి మరియు ఒంటరిగా నడుస్తున్నప్పుడు వాయిస్ హెచ్చరికల కోసం వాయిస్ రీడౌట్ ఆన్ చేయండి.',
      ob_2_title: '1. సురక్షిత మార్గాన్ని కనుగొనండి',
      ob_2_desc: 'వీధి దీపాలు, తెరిచి ఉన్న దుకాణాలు, పోలీస్ స్టేషన్లు మరియు ప్రమాద నివేదికల ఆధారంగా 3 మార్గాలను పోల్చండి.',
      ob_3_title: '2. లైవ్ ప్రయాణం & హెచ్చరికలు',
      ob_3_desc: 'లైవ్ GPS ట్రాకింగ్, సమయానికి చెక్-ఇన్, >200 మీటర్ల దారి మళ్లింపు హెచ్చరిక మరియు గమ్యానికి చేరుకున్న నిర్ధారణ పొందండి.',
      ob_4_title: '3. ప్రమాద నివేదికలు & ట్రస్ట్ స్కోర్',
      ob_4_desc: 'చీకటి వీధులు లేదా ప్రమాద ప్రదేశాలను ఫోటోతో నివేదించండి. మోడరేటర్ ఆమోదించిన నివేదికలు అందరికీ కనిపిస్తాయి.',
      ob_5_title: '4. తక్షణ SOS & ఫేక్ కాల్',
      ob_5_desc: 'SOS బటన్‌ను 3 సెకన్లు నొక్కి పట్టుకుని హెచ్చరిక పంపండి, సైరన్ మోగించండి, 112కు కాల్ చేయండి లేదా ఫేక్ కాల్ చేయండి.',

      page_profile: 'ప్రొఫైల్',
      page_settings: 'సెట్టింగ్స్',
      page_tours: 'ప్రయాణాలు',
      page_tracker: 'లైవ్ ట్రాకర్',
      page_reports: 'కమ్యూనిటీ నివేదికలు',
      page_validation: 'మార్గ ధృవీకరణ (R2)',
      page_moderator: 'మోడరేటర్ కన్సోల్',
      btn_edit: 'సవరించండి',
      btn_sign_in: 'సైన్ ఇన్',
      btn_sign_up: 'సైన్ అప్',
      btn_sign_out: 'సైన్ అవుట్',
      btn_create_account: 'ఖాతా సృష్టించండి',
      set_dark_mode: 'డార్క్ మోడ్',
      set_dark_sub: 'డార్క్ మరియు లైట్ థీమ్ మధ్య మారండి',
      set_saver: 'బ్యాటరీ సేవర్',
      set_saver_sub: 'బ్యాటరీ ఆదా కోసం యానిమేషన్లు ఆపండి',
      set_hc: 'హై కాంట్రాస్ట్',
      set_hc_sub: 'బార్డర్ మరియు బటన్ స్పష్టతను పెంచండి',
      set_voice: 'వాయిస్ రీడౌట్ (టెక్స్ట్-టు-స్పీచ్)',
      set_voice_sub: 'మార్గ స్కోర్లు మరియు భద్రతా హెచ్చరికలను బిగ్గరగా చదువుతుంది',
      set_lang: 'యాప్ భాష',
      set_lang_sub: 'ఇంగ్లీష్, తెలుగు, హిందీ మధ్య మారండి',
      set_replay_ob: 'పరిచయ గైడ్ మళ్ళీ చూడండి',
      set_delete_acc: 'ఖాతాను తొలగించండి',
      tours_total: 'మొత్తం ప్రయాణాలు',
      tours_avg: 'సగటు భద్రతా స్కోర్',
      tours_clear_all: 'అన్నీ తొలగించండి',
      reports_trust: 'నా ట్రస్ట్ స్కోర్',
      reports_today: 'ఈరోజు నివేదికలు',
      reports_submit: 'మోడరేషన్‌కు పంపండి',
      reports_use_loc: 'నా స్థానం ఉపయోగించండి'
    },

    hi: {
      brand: 'सेफगार्ड',
      status_protected: 'सुरक्षित',
      status_saver: 'बैटरी सेवर',
      status_live: 'लाइव ट्रैकिंग',
      status_alert: 'अलर्ट सक्रिय',
      tab_routes: 'सुरक्षित मार्ग',
      tab_map: 'सुरक्षा मानचित्र',
      tab_sos: 'SOS',
      menu_profile: '👤 प्रोफ़ाइल',
      menu_tours: '🧭 यात्रा मार्ग',
      menu_validation: '📊 मार्ग सत्यापन',
      menu_reports: '⚠️ समुदाय रिपोर्ट',
      menu_moderator: '♟ मॉडरेटर कंसोल',
      menu_settings: '⚙️ सेटिंग्स',
      menu_onboarding: '🎓 परिचय गाइड फिर से देखें',
      title_saver: 'बैटरी सेवर',
      title_theme: 'थीम बदलें',
      title_voice: 'वॉयस रीडआउट चालू/बंद',
      title_profile_menu: 'प्रोफ़ाइल मेनू',
      title_lang: 'भाषा',

      ph_from: 'प्रारंभ स्थान दर्ज करें',
      ph_to: 'गंतव्य दर्ज करें',
      btn_me: '📍 मैं',
      btn_find_routes: 'सुरक्षित मार्ग खोजें',
      btn_finding_routes: 'मार्ग खोजे जा रहे हैं…',
      btn_select_route: 'मार्ग चुनें',
      btn_start: '▶ शुरू करें',
      btn_preview: 'प्रीव्यू',
      btn_listen: '🔊 सुनें',
      route_safest: 'सबसे सुरक्षित',
      route_fastest: 'सबसे तेज़',
      route_balanced: 'संतुलित मार्ग',
      route_alternative: 'वैकल्पिक',
      lbl_safe: 'सुरक्षित',
      lbl_moderate: 'मध्यम',
      lbl_risk: 'जोखिम',
      msg_enter_both: 'प्रारंभ और गंतव्य दोनों दर्ज करें',
      msg_routes_found: '{count} मार्ग मिले। {best} मार्ग का सुरक्षा स्कोर {score} है, समय {min} मिनट।',
      msg_using_loc: 'आपका वर्तमान स्थान उपयोग किया जा रहा है',
      msg_loc_denied: 'लोकेशन अनुमति अस्वीकार — भारत का मानचित्र दिखाया जा रहा है',
      msg_voice_on: 'वॉयस रीडआउट चालू किया गया',
      msg_voice_off: 'वॉयस रीडआउट बंद किया गया',

      score_info_title: 'यह स्कोर कैसे काम करता है',
      score_info_intro: 'प्रत्येक सड़क खंड का स्कोर वास्तविक ओपनस्ट्रीटमैप डेटा, सामुदायिक रिपोर्ट और अनुमानित आगमन समय से निकाला जाता है।',
      si_lighting_title: '💡 स्ट्रीट लाइटिंग (L)',
      si_lighting_desc: 'OSM lit=yes (100), lit=no (0), या अज्ञात (50, कम विश्वास) पढ़ता है।',
      si_poi_title: '🏪 खुली दुकानें और स्थान (P)',
      si_poi_desc: 'आपके पहुंचने के समय पर opening_hours के अनुसार खुली दुकानों, फ़ार्मेसी और रेस्तरां को गिनता है।',
      si_police_title: '🚓 पुलिस स्टेशन की दूरी (Pol)',
      si_police_desc: 'निकटतम OSM पुलिस स्टेशन की दूरी के आधार पर स्कोर देता है (नज़दीक = अधिक स्कोर)।',
      si_hazard_title: '⚠️ सामुदायिक जोखिम रिपोर्ट (H)',
      si_hazard_desc: 'स्वीकृत रिपोर्ट की गंभीरता, पुष्टि, दूरी और समय क्षय का उपयोग करता है।',
      si_night_title: '🌙 रात (शाम 6 – सुबह 6)',
      si_night_max: 'अधिकतम सैद्धांतिक स्कोर: 85',
      si_day_title: '☀️ दिन (सुबह 6 – शाम 6)',
      si_day_max: 'अधिकतम सैद्धांतिक स्कोर: 80',
      si_green: 'हरा (70–100)',
      si_yellow: 'पीला (40–69)',
      si_red: 'लाल (0–39)',
      si_disclaimer: 'सुरक्षा स्कोर उपलब्ध भौगोलिक डेटा और सामुदायिक रिपोर्ट पर आधारित अनुमान हैं। ये व्यक्तिगत सुरक्षा की गारंटी नहीं देते हैं।',
      btn_got_it: 'समझ गया',

      zone_safe: 'सुरक्षित',
      zone_caution: 'सावधानी',
      zone_risk: 'जोखिम',
      place_all: 'सभी',
      place_police: '🚓 पुलिस',
      place_hospital: '🏥 अस्पताल',
      place_fire: '🚒 फायर',
      btn_report_hazard: '⚠️ खतरे की रिपोर्ट करें',
      live_to_dest: 'गंतव्य तक',
      live_off_route: 'मार्ग से दूर',
      live_checkin: 'चेक-इन',
      live_safe: '✅ सुरक्षित',
      live_track: '👁 ट्रैक',
      live_call: '📱 कॉल',
      live_sos: '🚨 SOS',
      live_stop: 'रोकें',
      live_demo: 'डेमो',
      msg_checkin_ok: 'सुरक्षित चेक-इन पूरा हुआ। संपर्कों को सूचित किया गया।',
      msg_deviation_alert: 'चेतावनी! सुरक्षित मार्ग से {dist} मीटर दूर हैं। संपर्कों को अलर्ट भेजा गया।',
      msg_missed_checkin: 'सुरक्षा चेक-इन छूट गया! विश्वसनीय संपर्कों को अलर्ट भेजा गया।',
      msg_arrived_title: '🎉 सुरक्षित पहुंच गए!',
      msg_arrived_speak: 'आप {dest} के {dist} मीटर के भीतर सुरक्षित पहुंच गए हैं।',
      msg_journey_started: '{route} मार्ग पर लाइव यात्रा शुरू हुई। सुरक्षित रहें।',
      msg_journey_stopped: 'लाइव यात्रा रोकी गई',

      checkin_title: '⏰ सुरक्षा चेक-इन',
      checkin_msg: 'क्या आप सुरक्षित हैं? टाइमर समाप्त होने से पहले पुष्टि करें।',
      btn_im_safe: '✅ मैं सुरक्षित हूं',
      btn_send_sos: '🚨 SOS भेजें',
      btn_view_tracker: 'ट्रैकर देखें',
      btn_done: 'पूर्ण',

      sos_hint: 'अलर्ट भेजने के लिए 3 सेकंड तक दबाकर रखें',
      sos_call_112: '📞 112 पर कॉल करें',
      sos_siren: '🔊 सायरन',
      sos_stop_siren: '⏹ सायरन बंद करें',
      sos_fake_call: '📱 फ़ेक कॉल',
      sos_contacts_title: 'विश्वसनीय संपर्क',
      sos_auto_notify: 'ऑटो-सूचना',
      sos_add_contact: '＋ संपर्क जोड़ें',
      sos_sending: 'आपके विश्वसनीय संपर्कों को अलर्ट भेजा जा रहा है…',
      sos_cancel: 'SOS रद्द करें',
      sos_cancelled: 'SOS रद्द किया गया',
      sos_ready_title: '✅ अलर्ट तैयार है',
      sos_share: 'शेयर करें',
      sos_sms: 'SMS भेजें',
      sos_close: 'मैं सुरक्षित हूं — बंद करें',
      msg_sos_speak: 'आपातकालीन SOS अलर्ट सक्रिय हो गया है। संपर्कों को सूचित करने के लिए तैयार है।',
      btn_save: 'सहेजें',
      btn_cancel: 'रद्द करें',

      ob_step_label: 'चरण {n} / {total}',
      ob_skip: 'छोड़ें',
      ob_back: '◀ पीछे',
      ob_next: 'आगे ▶',
      ob_finish: 'शुरू करें',
      ob_listen: '🔊 सुनें',
      ob_1_title: 'सेफगार्ड में आपका स्वागत है',
      ob_1_desc: 'अपनी पसंदीदा भाषा चुनें और अकेले चलते समय बोलकर अलर्ट सुनने के लिए वॉयस रीडआउट चालू करें।',
      ob_2_title: '1. सबसे सुरक्षित मार्ग खोजें',
      ob_2_desc: 'स्ट्रीट लाइट, खुली दुकानों, पुलिस स्टेशन और खतरों के आधार पर 3 मार्गों की तुलना करें।',
      ob_3_title: '2. लाइव यात्रा और ऑटो-अलर्ट',
      ob_3_desc: 'लाइव GPS ट्रैकिंग, नियमित चेक-इन, >200 मीटर मार्ग भटकने पर अलर्ट और आगमन सूचना पाएं।',
      ob_4_title: '3. सामुदायिक खतरा रिपोर्ट',
      ob_4_desc: 'अंधेरी सड़क या खतरे की फ़ोटो के साथ रिपोर्ट करें। मॉडरेटर द्वारा सत्यापित रिपोर्ट मानचित्र पर दिखती हैं।',
      ob_5_title: '4. तुरंत SOS और फ़ेक कॉल',
      ob_5_desc: '3 सेकंड तक SOS दबाकर संपर्कों को अलर्ट भेजें, सायरन बजाएं, 112 कॉल करें या फ़ेक कॉल चलाएं।',

      page_profile: 'प्रोफ़ाइल',
      page_settings: 'सेटिंग्स',
      page_tours: 'यात्राएं',
      page_tracker: 'लाइव ट्रैकर',
      page_reports: 'समुदाय रिपोर्ट',
      page_validation: 'मार्ग सत्यापन (R2)',
      page_moderator: 'मॉडरेटर कंसोल',
      btn_edit: 'संपादित करें',
      btn_sign_in: 'साइन इन',
      btn_sign_up: 'साइन अप',
      btn_sign_out: 'साइन आउट',
      btn_create_account: 'खाता बनाएं',
      set_dark_mode: 'डार्क मोड',
      set_dark_sub: 'डार्क और लाइट थीम के बीच बदलें',
      set_saver: 'बैटरी सेवर',
      set_saver_sub: 'बैटरी बचाने के लिए एनिमेशन बंद करें',
      set_hc: 'हाई कंट्रास्ट',
      set_hc_sub: 'बॉर्डर और बटन की स्पष्टता बढ़ाएं',
      set_voice: 'वॉयस रीडआउट (टेक्स्ट-टू-स्पीच)',
      set_voice_sub: 'मार्ग स्कोर और सुरक्षा अलर्ट जोर से पढ़ता है',
      set_lang: 'ऐप भाषा',
      set_lang_sub: 'अंग्रेज़ी, तेलुगु और हिंदी के बीच बदलें',
      set_replay_ob: 'परिचय गाइड फिर से देखें',
      set_delete_acc: 'खाता हटाएं',
      tours_total: 'कुल यात्राएं',
      tours_avg: 'औसत सुरक्षा स्कोर',
      tours_clear_all: 'सभी हटाएं',
      reports_trust: 'मेरा ट्रस्ट स्कोर',
      reports_today: 'आज की रिपोर्ट',
      reports_submit: 'मॉडरेशन के लिए भेजें',
      reports_use_loc: 'मेरा स्थान उपयोग करें'
    }
  };

  function getLang() {
    try {
      const l = localStorage.getItem(LANG_KEY);
      return l === 'te' || l === 'hi' || l === 'en' ? l : 'en';
    } catch {
      return 'en';
    }
  }

  function isVoiceEnabled() {
    try {
      return localStorage.getItem(VOICE_KEY) !== '0';
    } catch {
      return true;
    }
  }

  function setVoiceEnabled(on) {
    try {
      localStorage.setItem(VOICE_KEY, on ? '1' : '0');
    } catch { }
    if (!on && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { }
    }
    const vBtn = document.getElementById('voiceBtn');
    if (vBtn) {
      vBtn.setAttribute('aria-pressed', String(on));
      vBtn.textContent = on ? '🔊' : '🔇';
    }
    const vChk = document.getElementById('setVoice');
    if (vChk) vChk.checked = Boolean(on);
  }

  function t(key, vars = null) {
    const lang = getLang();
    let str = (DICT[lang] && DICT[lang][key]) || DICT.en[key] || key;
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v));
      }
    }
    return str;
  }

  function speak(keyOrText, vars = null, force = false) {
    if (!force && !isVoiceEnabled()) return false;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const lang = getLang();
    const text = (DICT[lang]?.[keyOrText] || DICT.en[keyOrText]) ? t(keyOrText, vars) : String(keyOrText || '');
    if (!text.trim()) return false;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const targetLang = SPEECH_LANG[lang] || 'en-IN';
      utter.lang = targetLang;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const exact = voices.find(v => v.lang && v.lang.toLowerCase() === targetLang.toLowerCase());
      const prefix = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(lang));
      if (exact || prefix) utter.voice = exact || prefix;
      utter.rate = 0.96;
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  }

  function applyTranslations(root = document) {
    const lang = getLang();
    document.documentElement.lang = lang;

    root.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
    });
    root.querySelectorAll('[data-i18n-title]').forEach(el => {
      el.setAttribute('title', t(el.dataset.i18nTitle));
    });
    root.querySelectorAll('[data-i18n-aria]').forEach(el => {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    });

    root.querySelectorAll('[data-lang-btn]').forEach(btn => {
      const active = btn.dataset.langBtn === lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const sel = document.getElementById('langSelect');
    if (sel) sel.value = lang;

    setVoiceEnabled(isVoiceEnabled());
  }

  function setLang(lang) {
    const next = lang === 'te' || lang === 'hi' ? lang : 'en';
    try { localStorage.setItem(LANG_KEY, next); } catch { }
    applyTranslations(document);
    window.dispatchEvent(new CustomEvent('safeguard:langchange', { detail: { lang: next } }));
  }

  window.SG_I18N = {
    t,
    getLang,
    setLang,
    speak,
    isVoiceEnabled,
    setVoiceEnabled,
    applyTranslations
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyTranslations(document));
  } else {
    applyTranslations(document);
  }
})();
