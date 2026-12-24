// Builds the generated parts of the site in docs/ from the extension's own
// tracker list, so the site never claims more than the extension does:
//   docs/assets/      copies of the tracker list and classifier for the email checker
//   docs/trackers/    every tracking company Unseen recognizes
//   docs/block/<x>/   a guide per well-known tracking tool
// Run after `npm run build:trackers`: `npm run build:site`.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../', import.meta.url);
const SITE = 'https://unseen.tinyward.org';
const CHROME = 'https://chromewebstore.google.com/detail/unseen-email-tracker-bloc/fibpgcjlnnookmhclhpmhmajileledhd';
const FIREFOX = 'https://addons.mozilla.org/firefox/addon/unseen-email-tracker-blocker/';
const CHECKED = 'December 9, 2026';
const LASTMOD = '2026-12-09';

const source = readFileSync(new URL('src/trackers-data.js', ROOT), 'utf8');
const context = {};
vm.runInNewContext(`${source}\nthis.TRACKER_LIST = TRACKER_LIST;`, context);
const LIST = context.TRACKER_LIST;

// Patterns per company, case-insensitively merged ("MailChimp" and "Mailchimp").
const companies = new Map();
for (const { name } of LIST) {
  const key = name.toLowerCase();
  const entry = companies.get(key) ?? { name, patterns: 0 };
  entry.patterns += 1;
  companies.set(key, entry);
}
const patternsFor = (...names) => names.reduce((n, name) => n + (companies.get(name.toLowerCase())?.patterns ?? 0), 0);

// Tools people search for by name. `names` must match the tracker list; the
// build fails if one stops matching, so a page never promises a block that
// the extension no longer does.
const TOOLS = [
  {
    slug: 'mailtrack', title: 'Mailtrack', names: ['Mailtrack', 'MailTrack.io'],
    who: 'Mailtrack is a Gmail extension that senders install to get read receipts. When you open their email, Mailtrack tells them, usually with a second check mark next to the sent message.',
    sees: 'whether you opened the email, when, and how many times',
  },
  {
    slug: 'hubspot', title: 'HubSpot email tracking', names: ['HubSpot', 'HubSpot Sales'],
    who: 'HubSpot is a sales and marketing platform. Its sales tools track emails that salespeople send from Gmail or Outlook, and its marketing emails track every newsletter it sends.',
    sees: 'when you open the email, often with a live notification to the salesperson, and which links you click',
  },
  {
    slug: 'mailchimp', title: 'Mailchimp open tracking', names: ['Mailchimp'],
    who: 'Mailchimp is one of the most used newsletter services. Open tracking is on by default, so most Mailchimp newsletters you receive carry a tracking pixel.',
    sees: 'which subscribers opened each newsletter and when, used for open rates and to sort readers into groups',
  },
  {
    slug: 'streak', title: 'Streak email tracking', names: ['Streak'],
    who: 'Streak is a CRM that runs inside Gmail. Senders who use it can turn on tracking for the emails they send.',
    sees: 'when and how often you viewed the email',
  },
  {
    slug: 'yesware', title: 'Yesware', names: ['Yesware'],
    who: 'Yesware is a sales tool for Gmail and Outlook. Salespeople use it to see who opens their emails and when to follow up.',
    sees: 'when you open the email and how many times',
  },
  {
    slug: 'mixmax', title: 'Mixmax', names: ['Mixmax'],
    who: 'Mixmax is a sales email tool for Gmail. It tracks opens of the emails and sequences that salespeople send.',
    sees: 'when you open the email, with a notification to the sender',
  },
  {
    slug: 'sendgrid', title: 'SendGrid open tracking', names: ['SendGrid'],
    who: 'SendGrid sends email for many apps and online shops, from receipts to newsletters. Senders can turn on open tracking, which adds a pixel to each message.',
    sees: 'whether and when you opened the message',
  },
  {
    slug: 'gmass', title: 'GMass', names: ['Gmass'],
    who: 'GMass is a Gmail extension for mass emails and mail merge. Senders who use it can turn on open tracking for a campaign.',
    sees: 'whether and when each recipient opened the email',
  },
  {
    slug: 'outreach', title: 'Outreach', names: ['Outreach.io'],
    who: 'Outreach is a sales engagement platform. Salespeople use it to send sequences of emails and to see how recipients respond.',
    sees: 'when you open the email and how often',
  },
  {
    slug: 'salesloft', title: 'Salesloft', names: ['SalesLoft'],
    who: 'Salesloft is a sales engagement platform. Its users send emails from Gmail or Outlook and see which ones were opened.',
    sees: 'when you open the email and how many times',
  },
  {
    slug: 'superhuman', title: 'Superhuman read receipts', names: ['Super Human'],
    who: 'Superhuman is a paid email client. Its read statuses add a tracking pixel to emails its users send, so they can see when you open them.',
    sees: 'when you open the email and how many times',
  },
  {
    slug: 'constant-contact', title: 'Constant Contact', names: ['Constant Contact', 'ConstantContact'],
    who: 'Constant Contact is a newsletter and email marketing service used by small businesses, clubs and non-profits.',
    sees: 'which subscribers opened each campaign',
  },
  {
    slug: 'convertkit', title: 'ConvertKit', names: ['ConvertKit'],
    who: 'ConvertKit is an email service for creators and newsletter writers.',
    sees: 'which subscribers opened each email, used for open rates and subscriber segments',
  },
  {
    slug: 'activecampaign', title: 'ActiveCampaign', names: ['ActiveCampaign'],
    who: 'ActiveCampaign is a marketing automation platform that sends newsletters and automated follow-up emails.',
    sees: 'whether and when you opened the email, which can trigger the next automated message',
  },
  {
    slug: 'klaviyo', title: 'Klaviyo', names: ['Klaviyo'],
    who: 'Klaviyo is an email and SMS platform used by many online shops for promotions, receipts and cart reminders.',
    sees: 'whether you opened the email, used to measure campaigns and sort customers into groups',
  },
  {
    slug: 'substack', title: 'Substack', names: ['Substack'],
    who: 'Substack is a newsletter platform. Writers who send paid or free newsletters through it can see how their emails perform.',
    sees: 'whether subscribers opened an email',
  },
  {
    slug: 'mailgun', title: 'Mailgun', names: ['MailGun'],
    who: 'Mailgun is an email delivery service that apps and websites use to send email. Senders can turn on open tracking, which adds a pixel to each message.',
    sees: 'whether and when you opened the message',
  },
  {
    slug: 'brevo', title: 'Brevo (Sendinblue)', names: ['SendInBlue'],
    who: 'Brevo, formerly Sendinblue, is an email marketing and transactional email service.',
    sees: 'which recipients opened an email and when',
  },
  {
    slug: 'intercom', title: 'Intercom', names: ['Intercom'],
    who: 'Intercom is a customer messaging platform. Companies use it to send product updates and support emails.',
    sees: 'whether you opened the message',
  },
  {
    slug: 'marketo', title: 'Marketo', names: ['Marketo'],
    who: 'Marketo is a marketing automation platform from Adobe, used mostly by larger companies to run email campaigns.',
    sees: 'when you open the email, tied to your profile in the sender\'s system',
  },
  {
    slug: 'aweber', title: 'AWeber', names: ['AWeber'],
    who: 'AWeber is an email marketing service used by small businesses and bloggers.',
    sees: 'which subscribers opened each message',
  },
  {
    slug: 'getresponse', title: 'GetResponse', names: ['GetResponse'],
    who: 'GetResponse is an email marketing and automation service.',
    sees: 'which subscribers opened each message and when',
  },
  {
    slug: 'polymail', title: 'Polymail', names: ['Polymail.io'],
    who: 'Polymail is an email client with read tracking for sales and outreach emails.',
    sees: 'when you open the email and how many times',
  },
  {
    slug: 'pipedrive', title: 'Pipedrive email tracking', names: ['PipeDrive'],
    who: 'Pipedrive is a sales CRM. When tracking is on, it adds a small, invisible pixel to emails its users send, either to every email by default or to single messages.',
    sees: 'when you open the email, with an optional alert to the sender',
  },
  {
    slug: 'postmark', title: 'Postmark open tracking', names: ['PostmarkApp'],
    who: 'Postmark is an email delivery service that apps and websites use to send email. Senders can turn on open tracking, which adds an invisible 1x1 image to each tracked HTML email.',
    sees: 'each time you open the email, and when available your location, operating system, browser and device',
  },
  {
    slug: 'mandrill', title: 'Mandrill (Mailchimp Transactional)', names: ['MandrillApp'],
    who: 'Mandrill, now Mailchimp Transactional, sends automated email for apps and websites. Its open tracking adds a 1-pixel image at the bottom of HTML emails.',
    sees: 'whether you opened the email, and the location, email client and operating system used to open it',
  },
  {
    slug: 'customer-io', title: 'Customer.io', names: ['Customer.io'],
    who: 'Customer.io is a messaging platform that companies use to send automated emails. Its open tracking adds an invisible pixel to emails; senders can set it to need the recipient\'s consent first.',
    sees: 'whether you opened the email',
  },
  {
    slug: 'close', title: 'Close CRM email tracking', names: ['Close.io'],
    who: 'Close is a CRM for sales teams. By default, it tracks the opens of every email its users send from within Close, using a tracking pixel.',
    sees: 'which email address opened the email, when, and how many times',
  },
  {
    slug: 'front', title: 'Front Seen receipts', names: ['FrontApp'],
    who: 'Front is a customer service platform. Its Seen receipts put an invisible, one-pixel tracking image in outbound emails, so the sender can see whether you viewed the message.',
    sees: 'whether and when you opened the message, with your name if you are one of up to 4 recipients saved as a contact',
  },
  {
    slug: 'hunter', title: 'Hunter email tracking', names: ['Hunter.io'],
    who: 'Hunter is a tool for finding email addresses and sending cold emails. When open tracking is on for a sequence, it adds a unique, invisible tracking pixel to every email in that sequence.',
    sees: 'when and how many times you opened each email',
  },
  {
    slug: 'yamm', title: 'Yet Another Mail Merge (YAMM)', names: ['Yamm'],
    who: 'Yet Another Mail Merge (YAMM) sends personalized mass emails from Gmail and Google Sheets. It embeds a tiny, invisible tracking image, a single-pixel gif, in each message to record opens.',
    sees: 'whether and when you opened the email, shown in the sender\'s spreadsheet',
  },
  {
    slug: 'amazon-ses', title: 'Amazon SES open tracking', names: ['Amazon SES'],
    who: 'Amazon Simple Email Service (SES) is the email sending service of Amazon Web Services, used by apps and websites to send email. With open tracking set up, SES inserts a 1 pixel by 1 pixel transparent GIF image, with a unique reference for each email, at the bottom of the message.',
    sees: 'exactly which message was opened and by whom, with each open counted separately',
  },
  {
    slug: 'zendesk', title: 'Zendesk Sell email tracking', names: ['Zendesk'],
    who: 'Zendesk Sell is the sales CRM from Zendesk. Emails that salespeople send from Sell are tracked automatically, and a Viewed icon in the lead, contact or deal\'s activity feed shows whether they were opened.',
    sees: 'whether you opened the email and how many times',
  },
  {
    slug: 'gem', title: 'Gem recruiting email tracking', names: ['Gem'],
    who: 'Gem is a recruiting platform that recruiters use to email candidates. When "Open message tracking" is checked, Gem inserts a transparent pixel in outgoing emails, and opening the email notifies the recruiter.',
    sees: 'that you opened the email',
  },
  {
    slug: 'mailjet', title: 'Mailjet open tracking', names: ['MailJet'],
    who: 'Mailjet, from Sinch, is an email marketing and delivery service. It tracks opens and clicks for senders\' campaign statistics; senders can ask recipients for consent to individual-level tracking, or turn on Anonymous Tracking so opens are not tied to individual contacts.',
    sees: 'whether you opened the email and clicked its links, tied to you unless the sender uses Anonymous Tracking or you have declined tracking',
  },
  {
    slug: 'mailbutler', title: 'Mailbutler email tracking', names: ['MailButler.io'],
    who: 'Mailbutler is an add-on for Apple Mail, Gmail and Outlook. Senders who use it get real-time notifications as soon as a recipient opens their email or clicks a link.',
    sees: 'whether and how many times you opened the email, when, where and on which device, and which links you clicked',
  },
  {
    slug: 'mailspring', title: 'Mailspring read receipts', names: ['GetMailSpring'],
    who: 'Mailspring is a desktop email app for Mac, Windows and Linux. Its Pro plan adds read receipts and link tracking, and notifies the sender the moment a message is opened or a link is clicked.',
    sees: 'whether you opened the email and which links you clicked',
  },
  {
    slug: 'contactmonkey', title: 'ContactMonkey email tracking', names: ['ContactMonkey'],
    who: 'ContactMonkey is an internal communications tool that companies use to send email to their employees from Outlook and Gmail. Every email sent with it is tracked.',
    sees: 'whether you opened the email, what you clicked, how long you read it, and your device and location',
  },
  {
    slug: 'sendy', title: 'Sendy newsletter tracking', names: ['Sendy.co'],
    who: 'Sendy is a self-hosted newsletter app that sends through Amazon SES. Its live reports show senders how each campaign performs as it happens.',
    sees: 'opens, clicks and locations for each campaign',
  },
];

for (const tool of TOOLS) {
  tool.patterns = patternsFor(...tool.names);
  if (!tool.patterns) throw new Error(`${tool.title}: no pattern in the tracker list matches ${tool.names.join(', ')}`);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page({ path, title, description, body, depth }) {
  const up = '../'.repeat(depth);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${SITE}/${path}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${SITE}/${path}">
  <meta property="og:image" content="${SITE}/icon.png">
  <link rel="icon" href="${up}icon.png">
  <link rel="stylesheet" href="${up}style.css">
</head>
<body>
<main>
  <header><img src="${up}icon.png" alt=""><a href="${up}">Unseen</a></header>
${body}
  <footer>Unseen is part of Tinyward, small privacy tools with as few permissions as possible. Also from Tinyward: <a href="https://guardian.tinyward.org">Extension Guardian</a>, a free checker that shows who owns a Chrome extension. <a href="${up}">Unseen home</a> · <a href="${up}privacy/">Privacy policy</a> · <a href="https://github.com/laboskiriste/unseen">Source code</a></footer>
</main>
</body>
</html>
`;
}

function write(path, html) {
  const dir = new URL(`docs/${path}`, ROOT);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('index.html', dir), html);
}

// 1. The email checker runs the extension's own classifier.
mkdirSync(new URL('docs/assets/', ROOT), { recursive: true });
copyFileSync(new URL('src/trackers-data.js', ROOT), new URL('docs/assets/trackers-data.js', ROOT));
copyFileSync(new URL('src/classify.js', ROOT), new URL('docs/assets/classify.js', ROOT));

// 2. One guide per tool.
const install = `<p><a class="button" href="${CHROME}">Add Unseen to Chrome, free</a> <a href="${FIREFOX}">Also for Firefox</a></p>`;
for (const tool of TOOLS) {
  const others = TOOLS.filter((t) => t !== tool).map((t) => `<a href="../${t.slug}/">${esc(t.title)}</a>`).join(' · ');
  write(`block/${tool.slug}/`, page({
    path: `block/${tool.slug}/`,
    depth: 2,
    title: `How to block ${tool.title} in Gmail`,
    description: `${tool.title} tells senders when you open their email. How it works, how to check if an email has it, and how to block it in Gmail for free.`,
    body: `  <h1>How to block ${esc(tool.title)} in Gmail</h1>
  <p class="muted">Checked ${CHECKED}. Written by the developer of Unseen, a free tracker blocker for Gmail.</p>
  <p>${esc(tool.who)}</p>

  <h2>What the sender sees</h2>
  <p>Through a tracking pixel, a tiny invisible image unique to you, the sender learns ${esc(tool.sees)}. Gmail loads images through its own proxy, which hides your IP address, but the open is still recorded. <a href="../../can-senders-see-when-you-open-email/">More on what Gmail does and doesn't hide</a>.</p>

  <h2>Check whether an email has it</h2>
  <p>In Gmail, open the email, click ⋮ and then <strong>Show original</strong>, copy the whole text and paste it into the <a href="../../check-email/">email tracker checker</a>. It lists every tracking pixel it finds and runs entirely in your browser.</p>

  <h2>Block it</h2>
  <h3>With Unseen (free)</h3>
  <p>Unseen recognizes ${tool.patterns} ${tool.title.split(' ')[0]} tracking ${tool.patterns === 1 ? 'pattern' : 'patterns'}, among ${LIST.length} patterns from ${companies.size} companies, and also blocks hidden 1×1 images. It blocks only the tracker, so the rest of the email looks normal, and shows a note naming who tried to track you. It can only see Gmail, and it's open source.</p>
  ${install}
  <h3>Without an extension</h3>
  <p>In Gmail's settings, set <strong>Images</strong> to <strong>Ask before displaying external images</strong>. That stops every tracking pixel, but also hides every normal picture until you click. <a href="../../block-email-tracking-gmail/">Step-by-step guide</a>.</p>

  <h2>Will the sender know I blocked it?</h2>
  <p>No. They see the same thing as when someone reads email with images off: no open is recorded.</p>

  <p>Other tools: ${others} · <a href="../../trackers/">All ${companies.size} companies Unseen recognizes</a></p>`,
  }));
}

// 3. The directory of every company.
const sorted = [...companies.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
const guides = Object.fromEntries(TOOLS.flatMap((t) => t.names.map((n) => [n.toLowerCase(), t.slug])));
const rows = sorted.map((c) => {
  const slug = guides[c.name.toLowerCase()];
  const label = slug ? `<a href="../block/${slug}/">${esc(c.name)}</a>` : esc(c.name);
  return `      <tr><td>${label}</td><td>${c.patterns}</td></tr>`;
}).join('\n');
write('trackers/', page({
  path: 'trackers/',
  depth: 1,
  title: `${companies.size} email tracking companies Unseen blocks in Gmail`,
  description: `Every email tracking company Unseen recognizes in Gmail, from Mailchimp and HubSpot to Mailtrack and Yesware: ${companies.size} companies, ${LIST.length} patterns, from open-source lists.`,
  body: `  <h1>Email trackers Unseen blocks</h1>
  <p class="muted">Updated ${CHECKED}: ${companies.size} companies, ${LIST.length} patterns.</p>
  <p>Unseen checks the address of every image in the emails you open in Gmail against these patterns. They come from the open-source Simplify and Trocker blocklists. Unseen also blocks hidden and 1×1 images from companies that aren't on the list, so the list is a floor, not a ceiling.</p>
  <p>Want to know which trackers are in a particular email? Use the <a href="../check-email/">email tracker checker</a>.</p>
  ${install}
  <div class="table">
  <table>
    <thead><tr><th>Company</th><th>Patterns</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
  </div>
  <p>Missing a tracker? <a href="https://github.com/laboskiriste/unseen/issues">Tell us on GitHub</a>.</p>`,
}));

console.log(`docs: ${TOOLS.length} guides, ${companies.size} companies, ${LIST.length} patterns`);

// Keep the sitemap's guide entries in step with TOOLS.
{
  const path = new URL('docs/sitemap.xml', ROOT);
  const xml = readFileSync(path, 'utf8');
  const kept = xml.split('\n').filter((l) => !l.includes('/block/'));
  const guides = TOOLS.map((t) => `  <url><loc>${SITE}/block/${t.slug}/</loc><lastmod>${LASTMOD}</lastmod></url>`);
  const end = kept.findIndex((l) => l.includes('</urlset>'));
  kept.splice(end, 0, ...guides);
  writeFileSync(path, kept.join('\n'));
}
