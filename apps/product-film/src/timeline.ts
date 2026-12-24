/** The film's clock. Every value is a frame at 30 fps; the music runs at 120 BPM, so a beat is 15 frames. */
export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;
export const DURATION = 810;

export const T = {
  // 1. Arrival: the mark becomes the first message, then everyone writes.
  markOpens: 6,
  firstRises: 38,
  crowdStarts: 40,
  arrivalTitle: 44,
  // 2. Inbox: the messages settle into one list, every row gets an owner.
  gather: 112,
  listCard: 114,
  inboxTitle: 146,
  owners: [156, 171, 186, 201, 216],
  select: 238,
  // 3. AI: the camera moves to the thread of the first customer.
  pan: 244,
  aiTitle: 262,
  thinking: 278,
  aiAnswer: 308,
  followUp: 356,
  handover: 374,
  takeOver: 428,
  agentReply: 440,
  // 4. Campaign: the customer's portrait becomes one of 1,200 dots.
  detach: 476,
  dots: 496,
  campaignTitle: 494,
  card: 506,
  audience: 512,
  optedOut: 548,
  willReceive: 566,
  fee: 582,
  start: 624,
  // 5. Closing: the dots meet in the mint dot of the mark.
  converge: 640,
  mark: 670,
  wordmark: 684,
  line: 696,
  // Back to the first frame.
  loop: 774,
} as const;
