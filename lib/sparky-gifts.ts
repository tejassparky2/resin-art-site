import type { GiftGuide } from "@/lib/gifts";

/**
 * Sparky3D Craft Co's occasion guides (/gifts/<slug> on sparky3dcraft.tech).
 * Written for Sparky from scratch: different headings, advice and questions
 * from yours3dindia.com's guides, so the two shops never share text. Same
 * slugs as the occasion banner uses. Facts only: what Sparky actually does
 * (free preview, approval before printing, photos before dispatch, name base
 * included, coloured filament, free delivery). Prices and dates come live.
 */
export const SPARKY_GIFT_GUIDES: GiftGuide[] = [
  {
    slug: "anniversary",
    name: "Anniversary",
    h1: "Anniversary coming up? Put the two of you on the shelf.",
    metaTitle: "Anniversary Gift Delhi NCR — 3D Figure of You Two from a Photo",
    metaDescription:
      "Sparky3D turns one couple photo into a full-colour 3D figure for your anniversary. Free preview, names on the base, printed in Delhi NCR and delivered free.",
    products: ["couple-figurine"],
    intro:
      "Dinner gets eaten, flowers wilt. A little 3D version of the two of you sits on the shelf for years. Pick a photo you both love, we design it, and nothing gets printed until you say it looks like you.",
    why: [
      "No two are alike: it is built from your own photo.",
      "The preview is free, so you judge the faces before spending on the print.",
      "Your names, your date or a private joke goes on the base.",
    ],
    ideas: [
      { title: "The photo that started it", text: "First trip, first selfie, the day you got engaged: we follow the pose in the picture." },
      { title: "Swap the outfits", text: "Want lehenga and sherwani instead of jeans? Ask in the design chat and see it change in the preview." },
      { title: "Go one size up", text: "Two people share the base, so Large or XL gives faces more room." },
    ],
    baseText: ["10 saal, still us ♡", "Rahul & Simran · 14.02.2016", "Mr & Mrs Forever"],
    faqs: [
      {
        question: "Our best photo is a printed one from years back. Will it work?",
        answer: "Usually, yes. Take a sharp phone photo of the print in daylight and upload that. If a face is too blurry, the preview shows it and you can try a different picture.",
      },
      {
        question: "Can we be standing together if we're far apart in the photo?",
        answer: "Yes. Tell us how you want to stand (side by side, holding hands, arm around the shoulder) and the preview is redrawn that way.",
      },
      {
        question: "Can I keep it a surprise?",
        answer: "Yes. You handle the design and approval on your phone, and we deliver to whatever address you give, with the parcel addressed to you or to them.",
      },
    ],
  },
  {
    slug: "wedding",
    name: "Shaadi gifts",
    h1: "The wedding gift nobody else at the shaadi will bring",
    metaTitle: "Wedding Gift Idea — Bride & Groom as a 3D Figure | Delhi NCR",
    metaDescription:
      "Gift the couple a 3D printed figure of themselves in wedding clothes. Designed from one photo, approved before printing, delivered free from Delhi NCR.",
    products: ["couple-figurine"],
    intro:
      "Envelopes get counted and forgotten, steel sets go into a cupboard. A figure of the bride and groom in their wedding look is the gift they unpack, show the whole family and keep. Send any good photo of them and we take it from there.",
    why: [
      "It gets talked about on the gift table.",
      "Friends or cousins can chip in for one standout piece.",
      "The couple's wedding look stays with them in full colour.",
    ],
    ideas: [
      { title: "Use the engagement photos", text: "Roka, sagai or a pre-wedding shoot all work if both faces are clear." },
      { title: "Keep the outfits simple", text: "Heavy zari and fine embroidery are turned into clean blocks of colour with a border, which is what looks good printed." },
      { title: "Cake topper too", text: "The same couple figure can stand on the wedding cake and go home afterwards." },
    ],
    baseText: ["Aman weds Kritika", "Shaadi Mubarak ♡", "Saat phere, one forever"],
    faqs: [
      {
        question: "The wedding is close. Can you make it in time?",
        answer: "Enter the wedding date at checkout under \"Need it by a date?\" and we reply on WhatsApp straight away with an honest answer. The order-by date on this page is a safe guide.",
      },
      {
        question: "We only have one photo of the couple, and it's from a party.",
        answer: "That's fine. We can change the outfits to wedding clothes in the design. You'll see the result in the preview before you order.",
      },
      {
        question: "Can it be delivered to the wedding venue or their home?",
        answer: "Yes, to any address in India. Make sure someone will be there to receive it.",
      },
    ],
  },
  {
    slug: "birthday",
    name: "Birthday surprises",
    h1: "Birthday gift idea: a pocket-sized version of the birthday person",
    metaTitle: "Unique Birthday Gift Delhi — Custom 3D Figure from a Photo",
    metaDescription:
      "A birthday gift they won't find in any market: a 3D figure of them from one photo. Free preview, a message on the base, free delivery across Delhi NCR and India.",
    products: ["solo-figurine", "custom-model"],
    intro:
      "Everyone already has enough mugs and perfume. A 3D figure of the birthday person, in their usual look and doing their favourite thing, gets an actual reaction. One clear photo is all we need.",
    why: [
      "Works for any age: a friend, a sibling, a parent, a child.",
      "You can add a hobby: cricket bat, guitar, laptop, gym look.",
      "The message on the base makes it feel personal.",
    ],
    ideas: [
      { title: "Their signature look", text: "The specs, the beard, the curls, the favourite jacket: the details that make friends say \"that's so them\"." },
      { title: "A milestone birthday", text: "18th, 30th, 50th: put the number on the base." },
      { title: "Something only you know", text: "A nickname or an inside joke on the base, kept short so it reads well." },
    ],
    baseText: ["Happy 30th, Kabir 🎂", "Birthday girl 👑", "Bhai ka birthday 🔥"],
    faqs: [
      {
        question: "Can you add a prop like a bat, a guitar or a pet?",
        answer: "Ask in the design chat. Most props work if they're chunky enough to print sturdily; the preview shows what's possible.",
      },
      {
        question: "The birthday is next week. Too late?",
        answer: "Check the delivery date shown on the product page, and add the birthday at checkout. We'll tell you on WhatsApp right away if it's tight.",
      },
      {
        question: "Can I make one for a child?",
        answer: "Yes, from a clear photo of the child. Keep the pose simple for the sturdiest print.",
      },
    ],
  },
  {
    slug: "for-parents",
    name: "For Mummy & Papa",
    h1: "A gift for Mummy and Papa that ends up in the drawing room",
    metaTitle: "Gift for Parents — 3D Figure of Mom & Dad from Their Photo",
    metaDescription:
      "Surprise your parents with a 3D printed figure of the two of them. Made from their photo, previewed free, with a message on the base. Delivered from Delhi NCR.",
    products: ["couple-figurine"],
    intro:
      "Parents are the hardest people to shop for: they say they need nothing. A 3D figure of the two of them, made from a photo they love, is the gift they keep showing relatives. You design it with us; they just open the box.",
    why: [
      "Perfect for their anniversary, a birthday, Diwali or Mother's and Father's Day.",
      "Siblings can order it together as one gift.",
      "Old wedding photos make lovely figures.",
    ],
    ideas: [
      { title: "Their wedding photo", text: "Recreate their wedding day look from an old album photo." },
      { title: "How they are today", text: "Papa's kurta, Mummy's favourite saree: everyday clothes look warm and familiar." },
      { title: "From the kids", text: "Sign the base from all the children." },
    ],
    baseText: ["Mummy ♡ Papa", "35 years of you two", "From Neha, Rohit & Anu"],
    faqs: [
      {
        question: "Can you use a photo from their wedding album?",
        answer: "Yes. Photograph the print clearly in good light and upload it. The preview shows how well the faces come through.",
      },
      {
        question: "I live abroad. Can I order for my parents in Delhi?",
        answer: "Yes. You design and approve online, and we deliver to their address in Delhi NCR or anywhere else in India.",
      },
      {
        question: "Can the grandchildren be added?",
        answer: "Yes. For three or more people we make a family piece; use the design studio and you'll see the family price.",
      },
    ],
  },
  {
    slug: "family",
    name: "The whole family",
    h1: "Your whole family, 3D printed on one base",
    metaTitle: "Family 3D Figure from Photo — Custom Family Miniature Delhi NCR",
    metaDescription:
      "Get your family as one 3D printed piece: parents, kids, grandparents, even the dog. Designed from your photo with a free preview and delivered free from Delhi NCR.",
    products: ["couple-figurine", "solo-figurine"],
    studioPrice: "family",
    intro:
      "Group photos end up in a phone gallery nobody scrolls. A family figure stays on the table where everyone sees it. Upload a family photo, or separate photos of each person, and we put everyone together on one base.",
    why: [
      "Everyone in one piece, from toddlers to grandparents.",
      "Separate photos are fine if you don't have one group picture.",
      "A good housewarming or Diwali gift for the family home.",
    ],
    ideas: [
      { title: "Line-up or huddle", text: "Standing in a row, kids in front, or everyone close together: say how you want them." },
      { title: "Add the pet", text: "Dogs and cats are family too. Send a clear photo of them as well." },
      { title: "Matching outfits", text: "Festive kurtas or team T-shirts make the group look neat." },
    ],
    baseText: ["The Sharmas 🏠", "Hum paanch ♡", "Family first"],
    faqs: [
      {
        question: "Do you need one photo with everyone in it?",
        answer: "No. Send one clear photo per person if that's easier, and tell us how to arrange them.",
      },
      {
        question: "How is a family piece priced?",
        answer: "By the number of people. The design studio shows the family price before you order, and each extra person is added to it.",
      },
      {
        question: "Is there a limit on how many people?",
        answer: "Larger groups need a bigger base. Message us on WhatsApp with the number and we'll suggest a size.",
      },
    ],
  },
  {
    slug: "pet-miniature",
    name: "Pets",
    h1: "Your dog or cat as a 3D figure, from a photo",
    metaTitle: "Pet Miniature from Photo — Custom 3D Dog & Cat Figure India",
    metaDescription:
      "Turn your dog, cat or any pet into a full-colour 3D printed figure. Made from your photos, previewed free and delivered from Delhi NCR across India.",
    products: ["custom-model", "solo-figurine"],
    intro:
      "Your pet's coat pattern, ears and that one look they give you: we design a 3D figure from your photos and print it in colour. Pets can also stand next to you on your own figure.",
    why: [
      "Every coat colour and marking is designed in.",
      "A comforting keepsake if you've lost a pet.",
      "Great gift for any pet parent you know.",
    ],
    ideas: [
      { title: "Send more than one photo", text: "Side and front shots help us get the markings right." },
      { title: "Their favourite spot", text: "Sitting, lying down, with a toy: pick a pose they actually do." },
      { title: "You and your pet", text: "Add your pet to a solo figure of you." },
    ],
    baseText: ["Bruno 🐾", "Good boy forever", "Mithu ♡ 2014–2026"],
    faqs: [
      {
        question: "What photos work best for a pet?",
        answer: "Sharp, well-lit photos at the pet's eye level, ideally from the front and the side.",
      },
      {
        question: "Can you make a memorial figure of a pet who passed away?",
        answer: "Yes, from any photos you have. We'll go slowly with the design and change it until it looks right to you.",
      },
      {
        question: "Can you do birds or rabbits too?",
        answer: "Message us with a photo. Most pets work; we'll tell you honestly before you order.",
      },
    ],
  },
  {
    slug: "for-couples",
    name: "Couples",
    h1: "Couple goals, but in 3D",
    metaTitle: "Couple Gift — Personalised 3D Couple Figure from Your Photo",
    metaDescription:
      "A 3D printed figure of you and your partner, made from one photo. Free preview, approve it before printing, a line on the base, free delivery from Delhi NCR.",
    products: ["couple-figurine"],
    intro:
      "For a roka, an engagement, moving in together or just because. We turn a photo of the two of you into one full-colour figure, and you approve it before printing.",
    why: [
      "Works for every couple milestone, not just one day a year.",
      "Each of you can pick your own outfit.",
      "Looks great on a desk, a bedside table or a bookshelf.",
    ],
    ideas: [
      { title: "Your travel photo", text: "Recreate the trip: Manali jackets, Goa shirts, Ladakh shades." },
      { title: "Your shared hobby", text: "Holding hands with a guitar, rackets or a coffee mug." },
      { title: "Your inside joke", text: "Keep it short for the base so the letters print clearly." },
    ],
    baseText: ["You & me ♡", "Ankit + Pooja", "Since day one"],
    faqs: [
      {
        question: "Does it have to be a posed photo?",
        answer: "No. Candid photos work well as long as both faces are clear.",
      },
      {
        question: "Can we be wearing different clothes than in the photo?",
        answer: "Yes. Say what you'd like in the design chat and the preview updates.",
      },
      {
        question: "Can I see it before it ships?",
        answer: "Yes. We send photos of the finished piece before dispatch.",
      },
    ],
  },
  {
    slug: "for-husband",
    name: "For your husband",
    h1: "Gift for husband: a 3D figure of him, or of the two of you",
    metaTitle: "Gift for Husband — Custom 3D Figure from His Photo | Delhi NCR",
    metaDescription:
      "A gift your husband will actually keep on his desk: a 3D figure of him, or of the two of you, made from one photo. Free preview, free delivery from Delhi NCR.",
    products: ["solo-figurine", "couple-figurine"],
    intro:
      "If his answer to \"what do you want?\" is always \"nothing\", this is it. A 3D figure of him in his usual style, his gym look or his cricket gear, or a figure of the two of you.",
    why: [
      "Something for his office desk that people will ask about.",
      "Easy to make about his hobby.",
      "Ready for his birthday, your anniversary or Karwa Chauth.",
    ],
    ideas: [
      { title: "Desk mode", text: "Laptop, specs, coffee: the way he looks at work." },
      { title: "Sports mode", text: "Team jersey, bat or football." },
      { title: "The two of you", text: "Pick the couple figure for an anniversary." },
    ],
    baseText: ["My hero ♡", "Best husband, officially", "Mr. Always Right 😄"],
    faqs: [
      {
        question: "Can I design it without him finding out?",
        answer: "Yes. Everything happens in the design studio and on WhatsApp with you.",
      },
      {
        question: "Can it go to his office?",
        answer: "Yes. Give us his office address and a phone number for the courier.",
      },
      {
        question: "He has a beard and wears glasses. Will that show?",
        answer: "Yes. Beards, glasses and hairstyles are designed in. Check them in the preview.",
      },
    ],
  },
  {
    slug: "for-wife",
    name: "For your wife",
    h1: "Gift for wife: a 3D figure she'll want on display",
    metaTitle: "Gift for Wife — Personalised 3D Figure from Her Photo",
    metaDescription:
      "Make your wife a full-colour 3D figure of herself or of the two of you, from one photo. You approve the free preview first. Free delivery from Delhi NCR.",
    products: ["solo-figurine", "couple-figurine"],
    intro:
      "Jewellery and clothes are lovely, but she can pick those herself. A 3D figure of her, or of the two of you, made from a photo she likes, is the gift with a story.",
    why: [
      "Made from a photo she already loves.",
      "Her favourite saree, suit or dress, in colour.",
      "Ready for her birthday, your anniversary or Women's Day.",
    ],
    ideas: [
      { title: "Her best photo", text: "The one she uses as her DP is usually the right one." },
      { title: "Festive look", text: "A Diwali or wedding look, with patterns simplified to clean colours." },
      { title: "With the kids", text: "Make it a family piece with the children." },
    ],
    baseText: ["My queen 👑", "Love you, Priya", "Wifey ♡"],
    faqs: [
      {
        question: "Can you get her saree right?",
        answer: "We keep the colours and a border; very fine patterns are simplified so they print clearly.",
      },
      {
        question: "Can I change her hairstyle or outfit?",
        answer: "Yes, in the design chat. You'll see it in the preview.",
      },
      {
        question: "How long does it take?",
        answer: "The product page shows the expected delivery date for an order placed today.",
      },
    ],
  },
  {
    slug: "for-girlfriend",
    name: "For your girlfriend",
    h1: "Gift for girlfriend: the two of you, 3D printed",
    metaTitle: "Gift for Girlfriend — Custom 3D Couple Figure from a Photo",
    metaDescription:
      "A cute, personal gift for your girlfriend: a 3D printed figure of the two of you or just her. From one photo, with a free preview. Delivered across Delhi NCR.",
    products: ["couple-figurine", "solo-figurine"],
    intro:
      "Something she can't get anywhere else and will keep on her desk: a 3D figure of the two of you, made from your favourite photo together. You approve every detail first.",
    why: [
      "Way more personal than flowers or chocolates.",
      "She'll recognise the photo it came from.",
      "Fits her birthday, your anniversary or Valentine's Day.",
    ],
    ideas: [
      { title: "Your first photo together", text: "The one that started it all." },
      { title: "Her favourite outfit", text: "The dress or kurta she loves." },
      { title: "A pet", text: "Got a dog together? Add it." },
    ],
    baseText: ["Mine ♡", "Tu hi meri jaan", "Since our first coffee ☕"],
    faqs: [
      {
        question: "Can I keep it a surprise?",
        answer: "Yes. You do the design and approval, and we deliver wherever you say.",
      },
      {
        question: "Is it fragile?",
        answer: "It's a solid print, packed carefully. If it arrives damaged, send an unboxing photo within 48 hours and we print it again free.",
      },
      {
        question: "Can I just order a figure of her?",
        answer: "Yes, pick the solo figure.",
      },
    ],
  },
  {
    slug: "for-boyfriend",
    name: "For your boyfriend",
    h1: "Gift for boyfriend: a mini him (or a mini you two)",
    metaTitle: "Gift for Boyfriend — Custom 3D Figure from His Photo",
    metaDescription:
      "Give your boyfriend a 3D figure of himself, or of the two of you, made from a photo. Free design preview first, free delivery across Delhi NCR and India.",
    products: ["solo-figurine", "couple-figurine"],
    intro:
      "Better than another wallet or watch. A 3D figure of him, in his gaming hoodie, gym look or biker jacket, or a figure of the two of you together.",
    why: [
      "He'll actually put it on display.",
      "Can show what he's into: gaming, cricket, bikes, music.",
      "Fits his birthday, your anniversary or Valentine's Day.",
    ],
    ideas: [
      { title: "Gamer", text: "Headphones on, controller in hand." },
      { title: "Biker or traveller", text: "Jacket and helmet, or the trek look." },
      { title: "Couple", text: "The two of you from your best photo." },
    ],
    baseText: ["My player 1 🎮", "Love you, Arjun", "Us ♡"],
    faqs: [
      {
        question: "Can you add his headphones or helmet?",
        answer: "Yes, as long as the item is big enough to print sturdily. Ask in the design chat.",
      },
      {
        question: "Can you deliver to his PG or hostel?",
        answer: "Yes, to any address in India. Add a phone number that will be picked up.",
      },
      {
        question: "What if I don't like the preview?",
        answer: "Ask for changes as many times as you need. You only order once you're happy.",
      },
    ],
  },
  {
    slug: "christmas",
    name: "Christmas",
    occasion: "christmas",
    h1: "Christmas gift idea: a 3D figure, in a Santa cap if you like",
    metaTitle: "Christmas Gift India — Personalised 3D Figure from Your Photo",
    metaDescription:
      "Order a personalised 3D figure for Christmas: from one photo, with a free preview and a festive line on the base. See the last safe order date for Delhi NCR.",
    products: ["couple-figurine", "solo-figurine"],
    intro:
      "Christmas gifts arrive in a rush, so order early. A 3D figure from a photo, maybe in a Santa cap or a red sweater, makes a gift that's still on the shelf next December.",
    why: [
      "Works for family, partners, friends and Secret Santa at work.",
      "Festive outfits are easy to add.",
      "The date panel below tells you the last safe day to order.",
    ],
    ideas: [
      { title: "Santa caps for everyone", text: "Add caps or red sweaters in the design." },
      { title: "Office Secret Santa", text: "A figure of your giftee in their work look." },
      { title: "The family", text: "Everyone together for the family table." },
    ],
    baseText: ["Merry Christmas 🎄", "Ho ho ho, Riya!", "Christmas 2026 ⭐"],
    faqs: [
      {
        question: "When should I order for Christmas?",
        answer: "By the order-by date shown on this page. Later orders may still make it; message us and we'll tell you honestly.",
      },
      {
        question: "Can I add a Santa cap?",
        answer: "Yes, ask in the design chat.",
      },
      {
        question: "Can you send it to someone in another city?",
        answer: "Yes, free delivery anywhere in India.",
      },
    ],
  },
  {
    slug: "new-year",
    name: "New Year",
    occasion: "new-year",
    h1: "Start the new year with a gift they'll keep all year",
    metaTitle: "New Year Gift Idea — Custom 3D Figure from a Photo India",
    metaDescription:
      "A personalised New Year gift: a 3D printed figure from one photo, with the year on the base. Free preview first and free delivery from Delhi NCR.",
    products: ["couple-figurine", "solo-figurine"],
    intro:
      "Mark the new year with a gift that lasts beyond the party: a figure of a partner, a friend or the whole family, with the year on the base.",
    why: [
      "The year on the base turns it into a keepsake.",
      "Good for partners, parents and the team.",
      "Order-by date shown below.",
    ],
    ideas: [
      { title: "Party look", text: "Sequins, blazers, party hats." },
      { title: "The year's best moment", text: "A photo from a trip or an event this year." },
      { title: "Family at home", text: "Everyone together to start the year." },
    ],
    baseText: ["Hello 2027 ✨", "New year, same us ♡", "Cheers to us 🥂"],
    faqs: [
      {
        question: "Will it arrive before 1 January?",
        answer: "If you order by the date shown on this page. Add your date at checkout and we'll confirm.",
      },
      {
        question: "Can I put the year on the base?",
        answer: "Yes, any short text.",
      },
      {
        question: "Can I order several for friends?",
        answer: "Yes. For many pieces, see our corporate and bulk gifts page.",
      },
    ],
  },
  {
    slug: "valentines",
    name: "Valentine's Day",
    occasion: "valentines",
    h1: "A Valentine's gift with both of you in it",
    metaTitle: "Valentine's Day Gift — Custom 3D Couple Figure from Photo",
    metaDescription:
      "Order a 3D printed couple figure for Valentine's Day, made from your photo. Free preview, a love note on the base, delivered free. Last safe order date shown.",
    products: ["couple-figurine", "solo-figurine"],
    intro:
      "Roses are over by the weekend. A 3D figure of the two of you, from the photo you love most, is still there on the next Valentine's. Order early: February fills up fast.",
    why: [
      "Personal and lasting.",
      "Approve every detail before printing.",
      "Order-by date shown below.",
    ],
    ideas: [
      { title: "Red and pink", text: "Match outfits in Valentine colours." },
      { title: "A favourite memory", text: "A trip, a date or the proposal." },
      { title: "Hearts on the base", text: "Emojis print in colour." },
    ],
    baseText: ["Be mine ♡", "Happy Valentine's, jaan", "You + me = ❤️"],
    faqs: [
      {
        question: "When do I need to order for Valentine's Day?",
        answer: "By the order-by date on this page.",
      },
      {
        question: "Can it be a surprise?",
        answer: "Yes. You design it, we deliver it.",
      },
      {
        question: "Can I add a heart emoji to the base?",
        answer: "Yes, emojis print in colour.",
      },
    ],
  },
  {
    slug: "retirement-farewell",
    name: "Farewell & retirement",
    h1: "Farewell or retirement gift: the colleague, as a 3D figure",
    metaTitle: "Retirement & Farewell Gift — Custom 3D Figure for a Colleague",
    metaDescription:
      "A farewell or retirement gift for a colleague, boss or teacher: a 3D figure of them from one photo, with a thank-you on the base. Delivered from Delhi NCR.",
    products: ["solo-figurine", "custom-model"],
    intro:
      "After years together, a card signed by everyone isn't enough. A 3D figure of them, in their office look or doing what they'll do next, says thank you properly.",
    why: [
      "Something they'll keep from their working life.",
      "The team can share the cost.",
      "Works for bosses, colleagues, teachers and mentors.",
    ],
    ideas: [
      { title: "Their work look", text: "Lab coat, uniform, a laptop or a stack of files." },
      { title: "Their next chapter", text: "Golf, gardening, travel or time with grandchildren." },
      { title: "From the whole team", text: "A thank-you from everyone on the base." },
    ],
    baseText: ["Thank you, Sir 🙏", "Happy retirement, Gupta ji", "Farewell, legend ✈️"],
    faqs: [
      {
        question: "We need it for a farewell next week.",
        answer: "Add the date at checkout and we'll reply on WhatsApp with an honest answer.",
      },
      {
        question: "Can you add the company logo?",
        answer: "Tiny logos don't print well at this size, so we use the company colours instead. Ask in the design chat.",
      },
      {
        question: "Can we deliver it to the office?",
        answer: "Yes, anywhere in India.",
      },
    ],
  },
];

export function sparkyGiftGuide(slug: string): GiftGuide | undefined {
  return SPARKY_GIFT_GUIDES.find((g) => g.slug === slug);
}
