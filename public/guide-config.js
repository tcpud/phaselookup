/*
 * Tahoe Cedars property guide: wording and links.
 *
 * Edit text and links here. The logic in guide.js does not need to change.
 * url: null hides that link until a page exists.
 * external: true adds "(external site)" to the link text.
 */
window.TCGuideConfig = {
  // Same data file the existing phase lookup uses.
  dataUrl: "phases.json",

  destinations: {
    relocation:     { url: "https://tahoecedars-tcpud.hub.arcgis.com/pages/customer-service-relocations" },
    permits:        { url: "https://tahoecedars-tcpud.hub.arcgis.com/pages/customer-service-relocations" },
    assistance:     { url: "https://tahoecedars-tcpud.hub.arcgis.com/pages/customer-service-relocations" },
    contact:        { url: "https://tahoecedars-tcpud.hub.arcgis.com/pages/contact-us" },
    signup:         { url: "https://lp.constantcontactpages.com/sl/99xv9G7", external: true },
    communications: { url: null },  // past project communications page: add when available
  },

  copy: {
    heading: "What does this project mean for my property?",
    linksHeading: "Next steps",
    intro: "Enter your Tahoe Cedars service address to see your construction phase and whether you need to relocate your water service.",
    fieldLabel: "Service address",
    fieldHint: "Enter the property’s service address, not your mailing address. Start typing, then choose your address from the list.",
    submit: "Find my property",
    loading: "Checking your property…",
    emptyError: "Enter your service address.",
    noMatchHeading: "We couldn’t find that service address.",
    noMatchText: "Check the address or contact the project team for help. Try just the house number and street name, for example “7009 7th Ave.”",
    multiHeading: "Select your service address.",
    errorHeading: "The property lookup is temporarily unavailable.",
    errorText: "Please try again or contact the project team.",
    retry: "Try again",
    checkAnother: "Check another address",
    editAddress: "Edit the address",
    phaseKnown: "Your property is in Phase {phase}.",
    phaseUnknown: "Your property’s construction phase has not been confirmed.",

    required: {
      tag: "Relocation required",
      heading: "Your property requires a service relocation.",
      text: "You are responsible for installing a private water line to connect your home to the new meter location.",
    },
    notRequired: {
      tag: "Relocation not required",
      heading: "You do not need to relocate your private service line.",
      text: "This project does not require you to relocate your private water service line.",
    },
    unknown: {
      tag: "Status not confirmed",
      heading: "Let’s confirm your property’s status.",
      text: "We couldn’t confirm whether relocation is required. This does not mean your property is exempt.",
    },
  },

  // Links shown with each result, in order. dest is a key in destinations.
  actions: {
    relocation: { label: "Learn more about the relocation process", dest: "relocation",
      text: "What relocation involves and how to get started." },
    permits: { label: "Learn more about permits", dest: "permits",
      text: "Which permits you need and how to request one." },
    assistance: { label: "Learn more about financial assistance", dest: "assistance",
      text: "Grant and reimbursement options for required relocations." },
    contact: { label: "Contact us", dest: "contact",
      text: "Ask the project team a question." },
    signup: { label: "Sign up for construction email updates", dest: "signup",
      text: "Get project news and construction updates by email." },
    communications: { label: "Read past project communications", dest: "communications",
      text: "Letters, notices, and updates sent to property owners." },
    contactQuestions: { label: "Contact us with questions", dest: "contact",
      text: "The project team can help with questions about your property." },
  },

  results: {
    required:    ["relocation", "permits", "assistance", "contact"],
    notRequired: ["signup", "communications", "contactQuestions"],
    unknown:     ["contact", "signup"],
    noMatch:     ["contact"],
    error:       ["contact"],
  },
};
