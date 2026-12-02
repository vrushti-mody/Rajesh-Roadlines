/* Site settings. Change these values; no other file needs editing to switch them.
 *
 * trackingEndpoint   The LR lookup (Netlify function, MongoDB). Staff enter LRs in /admin -> LR tracking.
 * submitEndpoint     Where the quote, pickup, contract rate, problem report and job application forms are saved
 *                    (Netlify function, MongoDB). Staff see them in /admin -> Inbox. Text only, no files.
 * careersEmail       Where "Email with CV" on the Careers page sends applications (the CV goes by email, never to the site).
 * chatEndpoint       When set (e.g. "https://app.rajeshrpl.in/api/public/chat"), Ask RRPL sends questions to
 *                    the platform's Claude-powered assistant. While null, Ask RRPL answers from this site's
 *                    own data (branches, FAQs, hazardous list, e-way bill rules).
 * contentEndpoint    The site's own content API (Netlify function, MongoDB). The chatbot's questions and answers and
 *                    the route and monsoon alerts load from here, so admin changes show at once. Leave as is.
 * chatMissEndpoint   Where Ask RRPL records questions it could not answer; staff see them in /admin.
 *
 * whatsappNumber and showSampleNotes can also be set in the admin (Company -> Site settings); the admin wins.
 * whatsappNumber     RRPL's WhatsApp Business number in international form without "+", e.g. "9198XXXXXXXX".
 *                    While null, WhatsApp buttons open WhatsApp with the message ready and let the
 *                    visitor pick the contact, so set this before launch.
 * showSampleNotes    true while the site is being reviewed: small yellow "Sample" tags mark every figure,
 *                    list or rule that RRPL still has to confirm. Set to false for launch.
 */
window.RRPL_CONFIG = {
  trackingEndpoint: "/api/track",
  submitEndpoint: "/api/submit",
  careersEmail: "info@rajeshrpl.in",
  chatEndpoint: null,
  contentEndpoint: "/api/content",
  chatMissEndpoint: "/api/chat-miss",
  whatsappNumber: "919619776999",
  showSampleNotes: true
};
