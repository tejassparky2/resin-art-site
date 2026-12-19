/**
 * Crawlers that get title, description and canonical inside <head> instead of
 * streamed into <body> (next.config.ts `htmlLimitedBots`). SEO plan C1, 1 Dec
 * 2026: OAI-SearchBot, PerplexityBot and ClaudeBot don't run JavaScript, and a
 * live OAI-SearchBot fetch of /products/solo-figurine got its canonical after
 * </head>.
 *
 * Next's default list (next/dist/shared/lib/router/utils/html-bots.js) plus AI
 * crawlers and Googlebot. Never /.*\/: that makes every customer wait for
 * metadata too, and the Next docs warn it lengthens response times.
 */
export const HTML_LIMITED_BOTS =
  /[\w-]+-Google|Google-[\w-]+|Googlebot|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|ClaudeBot|Claude-SearchBot|Claude-User|anthropic-ai|CCBot|Amazonbot|meta-externalagent|meta-externalfetcher|TelegramBot|DuckAssistBot|MistralAI-User/i;
