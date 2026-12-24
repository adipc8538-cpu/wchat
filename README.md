# W Chat चलाने का तरीका
1. Node.js 20.6+ लगाएँ।
2. Google Cloud Console में OAuth Web Client ID बनाएँ और साइट का पता Authorized JavaScript origins में डालें।
3. reCAPTCHA v2 (checkbox) की keys बनाएँ।
4. `.env.example` को `.env` नाम से कॉपी करके भरें। ADMIN_EMAIL = मालिक का Gmail।
5. `npm install` फिर `node --env-file=.env server.js`

## लाइव करने से पहले
- HTTPS वाला server लगाएँ और `db.json` की जगह असली database (जैसे PostgreSQL) लगाएँ।
- config.js में गाली की लिस्ट बढ़ाएँ। यह बुनियादी फ़िल्टर है।
- Privacy policy पेज और अकाउंट डिलीट का विकल्प अभी बाकी है।
- लेवल और इंतज़ार के आँकड़े config.js में बदलते हैं, एडमिन पैनल से नहीं।
- एक व्यक्ति के कई Google अकाउंट से लाइक अभी पूरी तरह नहीं रुकते।
