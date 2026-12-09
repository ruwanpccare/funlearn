# FunLearn — සකසා ගන්නා ආකාරය

## 1. දත්ත පදනම
1. https://supabase.com හි නව project එකක් සාදන්න.
2. **SQL Editor** → `supabase/schema.sql` හි සියල්ල paste කර **Run** කරන්න.
3. **Project Settings → API Keys** වෙතින් Project URL සහ **Publishable (anon) key** එක `config.js` ට දමන්න.
   `secret` / `service_role` key එක කිසිවිටෙක වෙබ් අඩවියට දමන්න එපා.

## 2. වෙබ් අඩවිය ක්‍රියාත්මක කිරීම
ගොනු double-click කර විවෘත කළොත් ලොගින් ක්‍රියා නොකරයි. Server එකකින් විවෘත කරන්න:

    python -m http.server 5500

ඉන්පසු http://localhost:5500 වෙත යන්න. Online දැමීමට මෙම folder එක Netlify, Vercel හෝ Cloudflare Pages වෙත upload කරන්න.

Supabase → **Authentication → URL Configuration** හි:
- **Site URL**: ඔබගේ අඩවියේ ලිපිනය
- **Redirect URLs**: `http://localhost:5500/` සහ online ලිපිනය

## 3. Google ලොගින්
1. https://console.cloud.google.com → **Google Auth Platform** → **Clients** → *Web application* client එකක් සාදන්න.
2. **Authorized JavaScript origins**: `http://localhost`, `http://localhost:5500`, සහ online ලිපිනය.
3. **Authorized redirect URIs**: Supabase → Authentication → Sign In / Providers → Google හි පෙන්වන Callback URL එක.
4. Client ID සහ Client Secret එම Supabase Google provider තිරයට දමා enable කරන්න. (Secret එක `config.js` ට දමන්න එපා.)
5. විකල්ප: Client ID එක `config.js` හි `googleClientId` ට දැමූ විට, browser එකේ Google ගිණුමකට ලොග් වී සිටින අයට **One Tap** මගින් කෙලින්ම පිවිසිය හැක.

## 4. දත්ත බලන ආකාරය
Supabase → **Table Editor**:
- `profiles` — දරුවාගේ නම, වයස, උපන් දිනය, භාරකරුගේ නම, ඊමේල්
- `login_events` — ලොගින් ID (`user_id`), ඊමේල්, ක්‍රමය, වේලාව

## සටහන්
- මුරපද Supabase Auth මගින් hash කර ගබඩා කරයි; ඔබගේ tables වල මුරපද නැත.
- Supabase හි නොමිලේ ඊමේල් සේවාව ඉතා සීමිතය. සැබෑ පරිශීලකයින්ට විවෘත කිරීමට පෙර **Custom SMTP** සකසන්න.
- ළමුන්ගේ තොරතුරු රැස් කරන නිසා, අඩවිය ප්‍රසිද්ධ කිරීමට පෙර කෙටි රහස්‍යතා ප්‍රතිපත්තියක් එකතු කරන්න.
