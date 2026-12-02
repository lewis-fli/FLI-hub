// NEGATIVE FIXTURE for `node scripts/verify.mjs ui-rules ui-rules-bad.css <this file>`. Every text token must FAIL.
// The dashes are written as escapes and decoded at import, so this source file holds no dash characters.
export default "Status: \u2013 (a placeholder dash). Owners \u2014 ask first. The color of the button is gray.";
