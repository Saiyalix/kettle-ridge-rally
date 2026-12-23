// People by the road, and small events at stops.
// where: 'road' (stands in a lay-by; body = the 3D figure) or 'stop' (a line in the stop's list; door = that line).
// when: { regions, weather, time:[from, to], stops, minDepth, if(trip) }. chain: only appears because of an earlier choice.
// Option fx are described in scenes.js; the note under a button is written from them, or given as `note` if it is a surprise.
// after: what happens next, one to three short sentences, 160 characters at most: it is read while already riding.
// bye: the last words when somebody has no goodbye among the options.
import { REGION } from './words.js';

const E = (id, who, title, art, body, when, text, options, more = {}) => ({ id, who, title, art, body, where: 'road', when, text, options, ...more });
const S = (id, who, title, art, door, stops, text, options, more = {}) => ({ id, who, title, art, body: null, where: 'stop', door, when: { stops, ...(more.when || {}) }, text, options, ...more, when: { stops, ...(more.when || {}) } });
const opt = (id, label, icon, fx, after, more = {}) => ({ id, label, icon, fx, after, ...more });
const bye = (after, label = 'Wave and ride on') => ({ id: 'bye', label, icon: 'wave', note: 'Costs nothing', after });

export const ENCOUNTERS = [
  // ---- Mika: a kind act that comes back
  E('mika', 'Mika', 'Out of petrol', 'rider', 'person_bike', { minDepth: 0 },
    'A rider in a blue helmet is shaking a small motorbike and listening to the tank. "It says half full," says Mika. "It has said half full since March."',
    [opt('share', 'Share some petrol', 'can', { fuel: -10, later: { id: 'mika_back', in: 3 }, card: 'mika' }, '"I owe you one," says Mika, and writes it on a glove. The glove has quite a list already.'),
      opt('coins', 'Give money for a can', 'coin', { coins: -8, later: { id: 'mika_back', in: 3 }, card: 'mika' }, '"I will pay you back," says Mika. People say that. Mika takes your name down, though.'),
      bye('You wave. Mika waves back with the petrol cap, which rolls into the ditch.')]),
  E('mika_back', 'Mika', 'The blue helmet again', 'rider', 'person_bike', {},
    'You know that blue helmet. Mika has a full tank, a new petrol gauge, and has been looking out for a sand-coloured Transalp for two days.',
    [opt('friend', 'Swap phone numbers', 'friend', { friend: 'Mika', moment: [7, 'Mika kept a promise written on a glove.'] }, '"Any hour," says Mika. "I am always a bit lost anyway, so I am never far."'),
      opt('fill', 'Accept a full can', 'can', { can: 1, coins: 15, moment: [7, 'Mika kept a promise written on a glove.'] }, 'Mika straps the can on, adds the money, and crosses your name off the glove.')], { chain: true, bye: 'Mika rides beside you for a bit, waving with both hands. That explains the ditches.' }),

  // ---- Doris the sheep
  E('farmer', 'Tom, a farmer', 'One short', 'farmer', 'person', { regions: ['meadow', 'coast', 'autumn', 'pines'] },
    '"Have you seen a sheep?" You have seen several. "This one is called Doris," says Tom. "She will look like she knows better."',
    [opt('look', 'Keep an eye out for Doris', 'sheep', { later: { id: 'doris', in: 2 } }, 'Tom draws her on the back of a feed bill. It is a cloud with a disappointed face.', { note: 'Costs nothing' }),
      opt('help', 'Help him count the others', 'clock', { time: 0.5, coins: 14, later: { id: 'doris', in: 2 } }, 'Forty-one, forty-one, and thirty-nine. He pays you for the two forty-ones.'),
      bye('"If she asks," Tom calls after you, "tell her dinner is at six."')]),
  E('doris', 'Doris', 'She knows better', 'sheep', 'sheep', {},
    'A sheep is standing in the lay-by, reading the timetable of a bus that stopped running years ago. She looks like the drawing. It is Doris.',
    [opt('home', 'Walk her to the nearest farm', 'sheep', { time: 0.7, coins: 32, later: { id: 'doris_wool', in: 3 }, card: 'doris', moment: [8, 'You found Doris. Doris did not think she was lost.'] }, 'She walks ahead of you the whole way, as if it was her idea. Tom sent the reward by telephone.'),
      opt('call', 'Ring Tom and tell him', 'talk', { coins: 14, card: 'doris' }, '"At the bus stop?" says Tom. A long pause. "She did say she would."'),
      bye('Doris watches you go. You have the feeling you missed your bus.', 'Leave her to her plans')], { chain: true }),
  E('doris_wool', 'Tom, a farmer', 'Something knitted', 'farmer', 'person_van', {},
    'Tom climbs out of a van. "My sister knits," he says, holding out something thick and round. "Doris supplied the wool. She wants you to have them."',
    [opt('take', 'Put them on the handlebars', 'hand', { part: 'warmgrips', moment: [7, 'Doris paid you back in wool.'] }, 'Warm grips, hand-made, and a faint smell of field. They fit exactly.', { if: t => !t.has('warmgrips') }),
      opt('sell', 'Say you have warm hands already', 'coin', { coins: 34 }, '"Then she will want you to have the money," says Tom. "She is very firm about it."'),
      opt('chat', 'Ask how Doris is', 'talk', { coins: 10, health: 8 }, '"Gone again," Tom says happily, and tightens a loose bolt on your bike while he looks at the horizon.')], { chain: true, bye: 'Tom puts them on his own hands and waves. They suit him.' }),

  // ---- Walter and the other Transalp
  E('walter', 'Walter', 'The same bike', 'oldman', 'person_bike', { minDepth: 1 },
    'An old man stands up from a motorbike in forty pieces. He looks at yours for a long while. "Two thousand and six," he says. "Mine too. Well. Mine will be again."',
    [opt('help', 'Hold the torch for a while', 'tools', { time: 1, health: 6, later: { id: 'walter_engine', in: 2 }, card: 'walter' }, 'You hold the torch. He talks to the carburettors by name. When you leave he has thirty-eight pieces, and a bolt of yours is tighter.'),
      opt('coins', 'Chip in for the next part', 'coin', { coins: -12, later: { id: 'walter_engine', in: 2 }, card: 'walter' }, '"That is a clutch cable," says Walter, folding the money very small. "I will let you know how it feels."'),
      opt('look', 'Let him look yours over', 'bike', { time: 0.3, later: { id: 'walter_engine', in: 2 } }, 'He walks round it twice. "Ah," he says. "So that is where that goes."')], { bye: 'He nods at your bike, not at you, and goes back to his forty pieces.' }),
  E('walter_engine', 'Walter', 'Listen to this', 'oldman', 'person_bike', {},
    'Walter again, and the bike has an engine in it now. No seat, no lights, but an engine. "Listen," he says, and presses the button. It runs. It runs like a sewing machine.',
    [opt('quiet', 'Listen all the way through', 'music', { time: 0.4, health: 10, later: { id: 'walter_ride', in: 3 } }, 'He switches it off and you both keep listening for a bit. Then he does your valves, as he has the spanner out anyway.'),
      opt('seat', 'Give him money for the seat', 'coin', { coins: -15, kit: 1, later: { id: 'walter_ride', in: 3 } }, '"I have been sitting on a bucket," Walter admits. He gives you his spare repair kit, wrapped in a clean cloth.'),
      bye('He lifts one hand without looking round. He is still listening.')], { chain: true }),
  E('walter_ride', 'Walter', 'Two Transalps', 'oldman', 'person_bike', {},
    'Two headlights in a lay-by: no, one headlight and a very proud man. Walter\'s Transalp has a seat, a plate and mud on it. "Four years," he says. "First time out. I thought I might find you."',
    [opt('ride', 'Ride together for a bit', 'friend', { friend: 'Walter', photo: 'Two Transalps, one road', card: 'transalps', moment: [10, 'Walter finished his Transalp, and the first ride was with you.'] }, 'For ten minutes there are two of them on the road. Neither of you says anything about it. At the junction he taps the tank twice: call me.'),
      opt('part', 'See what he has left over', 'gift', { part: 'pick', card: 'transalps', moment: [10, 'Walter finished his Transalp, and gave you what was left over.'] }, '"There are always parts left over," Walter says. "I have decided not to worry about it."')], { chain: true, bye: 'Two short beeps, one from each of you. In the mirror his headlight stays very straight.' }),

  // ---- The travelling dog
  E('dog', 'A dog', 'Not lost', 'dog', 'dog', {},
    'A dog sits in the lay-by with a stick. There is a tag on the collar. It says: "Not lost. Travelling."',
    [opt('throw', 'Throw the stick', 'dog', { time: 0.3, coins: 12, later: { id: 'dog_again', in: 3 }, card: 'dog' }, 'You throw it eleven times. The twelfth time the dog brings back somebody\'s old purse, and looks pleased about it.', { note: 'Takes 20 minutes' }),
      opt('ears', 'Scratch the ears', 'hand', { later: { id: 'dog_again', in: 3 } }, 'Left ear, right ear, left ear again. Then the dog gets up and trots off in the direction you came from, on business.', { note: 'Costs nothing' }),
      bye('The dog nods. You are fairly sure it nods.')]),
  E('dog_again', 'The dog', 'Still travelling', 'dog', 'dog', {},
    'The travelling dog is here. It has got here before you, which you decide not to think about. It looks at the road, then at the back of your bike.',
    [opt('on', 'Make room for a basket', 'dog', { part: 'basketdog', moment: [9, 'A travelling dog decided to travel with you.'] }, 'The dog steps in, turns round twice and sneezes. That is that, then.', { if: t => !t.has('basketdog') }),
      opt('snack', 'Share a sandwich', 'biscuit', { coins: 25 }, 'Half each. In return the dog digs up a tin. It is full of coins and one very old biscuit, which the dog keeps.'),
      bye('You wave. Four villages later there are paw prints on your seat.')], { chain: true }),

  // ---- Letters, jobs and couriers
  E('agnes', 'Agnes', 'A letter', 'oldwoman', 'person', { minDepth: 0 },
    'A woman at a gate holds up an envelope. "The post takes three days," says Agnes. "I have already taken forty years. Are you going past a café?"',
    [opt('take', 'Take the letter', 'letter', { job: 'letter' }, '"She sits in the corner," says Agnes. "She always sat in the corner. Whichever café it is, she will be there on a day like this."'),
      opt('stamp', 'Buy her a stamp instead', 'coin', { coins: -2 }, 'She looks at the stamp, then at the letterbox, then puts both hands behind her back. "Maybe Monday."'),
      bye('She holds the envelope up again for the next car. There is no next car.')]),
  E('rings', 'A best man', 'The rings', 'boy', 'person_van', { minDepth: 2, regions: ['meadow', 'autumn', 'coast', 'pines'] },
    'A young man in a very good suit is lying under a van. "Can you take two rings to a camp?" he asks from below. "Any camp. They keep moving the wedding to find me."',
    [opt('take', 'Take the rings', 'ring', { job: 'rings' }, 'He gives you a small box, then his flower as well, because it looks better on you.'),
      opt('help', 'Hand him the right spanner', 'tools', { time: 0.4, coins: 20 }, 'It is the third one. He drives off waving, with one shoe on the roof.'),
      bye('"No, no, go," says the van. "I nearly have it." Something falls off.')]),
  E('baker', 'Fleur, a baker', 'Forty warm buns', 'baker', 'person_van', {},
    'A small van, bonnet up, smelling wonderful. "The engine has given up but the buns have not," says Fleur. "They have about an hour of being perfect in them."',
    [opt('job', 'Take the buns to a market', 'bun', { job: 'buns' }, 'She counts out forty. She knows how this goes, so she puts one on top that is not counted.'),
      opt('buy', 'Buy one, still warm', 'coin', { coins: -4, boost: 'A warm bun' }, 'You eat it standing up and do not say a word until it is gone.'),
      opt('jump', 'Start the van off your battery', 'bike', { health: -3, coins: 18, boost: 'A warm bun' }, 'It coughs, it catches, it rolls. Fleur pays you in coins and butter.')], { bye: 'You ride off through a cloud of warm bun. It is a cruel thing to ride through.' }),
  E('courier', 'Priya, a courier', 'Too many parcels', 'van', 'person_van', { minDepth: 2 },
    'The van door will not shut. Priya is leaning on it with her whole back. "I have one that says To Whoever Is Nearest," she says. "How near are you?"',
    [opt('take', 'Say you are very near', 'parcel', { parcel: 1 }, 'The door shuts. Priya slides down it and sits there for a moment, enjoying that.'),
      opt('sort', 'Help her sort the van', 'clock', { time: 0.7, coins: 18, parcel: 1 }, 'Big ones at the back, tickers in the middle. "Clocks," Priya says quickly. "Four clocks."'),
      bye('You wave. She waves back, and eleven parcels get out.')]),

  // ---- Anywhere
  E('granny', 'Lotte, 81', 'Ice cream', 'oldwoman', 'person_bike', {},
    'A huge new motorbike is parked very neatly. Its rider is 81 and is polishing the mirror with her scarf. "You are not racing, are you?" says Lotte. "Good. I am only going for an ice cream."',
    [opt('ask', 'Ask where the ice cream is', 'talk', { tip: 1, card: 'lotte' }, 'She knows this road and the next two as well. She has had ice cream on all of them.'),
      opt('come', 'Go with her', 'biscuit', { coins: -6, time: 0.6, friend: 'Lotte', card: 'lotte', moment: [7, 'You went for an ice cream with Lotte, 81.'] }, 'Pistachio. She tells you about a gravel road in 1968 and writes her number on your napkin. "If you are ever stuck. I have a trailer."'),
      bye('She waves with one finger off the bars. The proper way.')]),
  E('cyclist', 'Bram, a cyclist', 'Uphill', 'cyclist', 'person', { regions: ['meadow', 'pines', 'snow', 'autumn', 'coast'] },
    '"It is uphill both ways," says Bram, who has clearly checked. He looks at your bike the way people look at a sofa.',
    [opt('tow', 'Let him hold on to the top', 'fuel', { fuel: -4, coins: 16 }, 'He sings the whole way up. At the top he goes quiet, looks down the other side, and is gone.'),
      opt('tube', 'Give him half your water', 'drop', { later: { id: 'bram_top', in: 2 } }, '"You are a saint," says Bram, and pours it over his head.', { note: 'Costs nothing' }),
      bye('"Nearly there!" you call. It is a lie, but a friendly one.')]),
  E('bram_top', 'Bram, a cyclist', 'Downhill', 'cyclist', 'person', {},
    'Bram is lying in the grass beside his bicycle, extremely happy. "I found the down part," he says. "It was here all along. I kept you a sandwich."',
    [opt('eat', 'Eat the sandwich', 'biscuit', { boost: 'Cheese and pickle' }, 'Cheese and pickle. It has been to the top of a hill and it tastes like it.'),
      opt('swap', 'Ask about the road ahead', 'map', { tip: 1, coins: 8 }, 'He has pushed a bicycle over most of it. Nobody knows a road better than that.')], { chain: true, bye: 'He raises the sandwich to you, lying down.' }),
  E('hiker', 'Noor, a hiker', 'Blisters', 'hiker', 'person', {},
    'Noor has her boots off and is showing her feet a map. "We were meant to be here," she says, pointing at a place two days away. "They have refused."',
    [opt('lift', 'Carry her rucksack ahead', 'bag', { fuel: -3, coins: 18 }, 'It weighs about the same as Noor. You leave it at the next gate as agreed. It says thank you. No, that is Noor, on the phone.'),
      opt('plaster', 'Give her your plasters', 'heart', { coins: 5, tip: 1 }, 'She puts on nine. Then she tells you what she walked past yesterday, which took all day, so she saw it well.'),
      bye('She lifts one bare foot and waves with that.')]),
  E('painter', 'Odile, a painter', 'Something is missing', 'painter', 'person', { time: [7, 20] },
    'Odile has painted the hills, the sky and the road. She squints at it, then at you. "It needs something in the middle," she says. "Something sand-coloured."',
    [opt('pose', 'Park in the middle', 'photo', { time: 0.5, coins: 16, photo: 'You, in oils', card: 'painter' }, 'Half an hour of standing still. She gets the lettering exactly right and gives you no face at all. "You were wearing a helmet," she says.'),
      opt('buy', 'Buy a small one', 'coin', { coins: -9, photo: 'A very small landscape', boost: 'A good mood' }, 'It is the size of a beer mat and has the whole valley in it.'),
      bye('In the finished painting there is a brown smudge, leaving.')]),
  E('photographer', 'Kofi, a photographer', 'The good light', 'photographer', 'person', { time: [16.3, 19.8] },
    '"Eleven minutes," says Kofi, looking at the sun. "Then it is over until tomorrow. Would you ride past? Slowly. As if you did not know I was here."',
    [opt('ride', 'Ride past, unaware', 'photo', { time: 0.2, coins: 16, photo: 'Eleven minutes of good light', card: 'kofi' }, 'You ride past four times, less and less naturally. The third is perfect, Kofi says. The fourth has your thumb up.'),
      opt('swap', 'Talk cameras', 'gift', { time: 0.3, part: 'camera' }, '"Take my old one," Kofi says. "It only works for people who stop."', { if: t => !t.has('camera') && t.stats.photos >= 2 }),
      bye('You ride past without stopping. Behind you: click. "Perfect!"')]),
  E('musician', 'Juno, a musician', 'No sound', 'musician', 'person_van', {},
    'A van with a double bass on the roof, and Juno in the driver\'s seat, turning a key that does nothing. "It was in tune this morning," Juno says.',
    [opt('jump', 'Lend some battery', 'bike', { health: -3, later: { id: 'gig', in: 2, stop: true }, coins: 6 }, 'The van starts in B flat. Juno has a gig further on. "Your name will be on the door," Juno says. "There may not be a door."'),
      opt('push', 'Push', 'walk', { time: 0.4, later: { id: 'gig', in: 2, stop: true } }, 'You push a van and a double bass up to the speed of a tired horse. It catches. Juno plays the horn, twice, beautifully.'),
      bye('A long low note follows you down the road.')]),
  S('gig', 'Juno, a musician', 'Juno is playing', 'musician', 'Someone here is playing a double bass', ['cafe', 'camp', 'market', 'view', 'garage', 'fuel'],
    'It is Juno, on a crate, with the bass and six listeners. Seven, now. There is a chair with your name on it. It is spelled wrong.',
    [opt('stay', 'Stay for the whole set', 'music', { time: 0.7, health: 6, friend: 'Juno', card: 'gig', moment: [8, 'Juno played a song about a van that would not start.'] }, 'One song is about a van that would not start. You are the second verse. Somebody oils your chain in time with the drums.'),
      opt('hat', 'Take the hat round', 'coin', { coins: 22, card: 'gig' }, 'You are good at it. Juno splits the hat with you and keeps the button.')], { chain: true }),
  E('twins', 'Pip and Pat', 'A disagreement', 'girl', 'person', { minDepth: 1 },
    'Two people at a picnic table, not speaking. Each has a sandwich. "You there," says one of them. "You look fair. Which one is better?"',
    [opt('left', 'Pick the left one', 'biscuit', { boost: 'A winning sandwich', coins: 6 }, 'Egg. The winner pays you in coins, the other pays you in looks.'),
      opt('right', 'Pick the right one', 'biscuit', { boost: 'A winning sandwich', coins: 6 }, 'Cheese and something. "It is mango," says the winner, and turns to the other: "It is the mango."'),
      opt('both', 'Say you need to try both again', 'talk', { time: 0.4, boost: 'Two sandwiches', kit: 1 }, 'You try both, four times. By the end they are laughing, there are no sandwiches left, and you have been given a repair kit for services to peace.')], { bye: '"Typical," say both of them, at the same time. It is a start.' }),
  E('boy', 'Milo, 7', 'The horn', 'boy', 'person', { time: [7, 20] },
    'A boy is standing on a wall making the arm movement that means horn. He has been doing it to cows.',
    [opt('honk', 'Do the horn', 'horn', { coins: 5, moment: [3, 'You did the horn for Milo, 7.'] }, 'He falls off the wall with happiness. It is a low wall. He gives you his bus money, and lives here anyway.'),
      opt('sit', 'Let him sit on the bike', 'gift', { time: 0.2, part: 'flag' }, 'He holds the bars and goes several hundred kilometres. Then he ties his flag on the back. "So people know," he says.', { if: t => !t.has('flag') }),
      opt('sit2', 'Let him sit on the bike', 'bike', { time: 0.2, coins: 12 }, 'He holds the bars and goes several hundred kilometres. His mother pays you for the quiet.', { if: t => t.has('flag') }),
      bye('You do the arm movement back at him. He is delighted. He has no horn.')]),
  E('lemonade', 'Bea, 9', 'Lemonade', 'girl', 'stall', { time: [8, 20], regions: ['meadow', 'autumn', 'coast', 'canyon'] },
    'A table, a jug, a cash box, and Bea, who has a badge that says MANAGER. "Two coins," she says. "Three with ice. We have no ice."',
    [opt('one', 'One, without ice', 'cup', { coins: -2, boost: 'Lemonade' }, 'It is mostly lemon. Your eyes open a good deal wider.'),
      opt('tip', 'Keep the change', 'coin', { coins: -10, boost: 'Lemonade', later: { id: 'bea_bear', in: 3 } }, 'She writes you a receipt, stamps it, and puts your copy in a folder. "Head office will be in touch," she says.'),
      bye('"We close at six," Bea says, and wipes the table hard.')]),
  E('bea_bear', 'Bea\'s father', 'From head office', 'van', 'person_van', {},
    'A tired man with a badge that says ASSISTANT flags you down. "You are the ten-coin customer," he says. "She sent me after you. There is a loyalty programme."',
    [opt('bear', 'Accept the bear', 'teddy', { part: 'teddy', card: 'bear', moment: [6, 'You were customer of the month at a lemonade stand.'] }, 'It is a small brown bear with a badge that says SAFETY OFFICER.', { if: t => !t.has('teddy') }),
      opt('cash', 'Ask for the cash version', 'coin', { coins: 30, card: 'bear' }, 'He counts it out from the box. It is all very small money and slightly sticky.')], { chain: true, bye: 'He writes "customer in a hurry" on a form. He looks worried about handing it in.' }),
  E('lostvan', 'Gus and Mo', 'Map upside down', 'camper', 'person_van', {},
    'A camper van with both doors open and a map the size of a bed sheet. "We are here," says Gus. "We are not," says Mo.',
    [opt('show', 'Turn the map round', 'map', { time: 0.2, coins: 14 }, 'A long silence. "That explains the sea," says Mo.'),
      opt('trade', 'Swap them your sense of direction', 'gift', { time: 0.4, part: 'map' }, 'You draw them one line on a napkin. They are so pleased with it that they give you the big map.', { if: t => !t.has('map') }),
      opt('tea', 'Have tea and be lost together', 'cup', { time: 0.5, boost: 'Camper tea', health: 4 }, 'The tea is excellent. Nobody finds out where you are, but the wobbly mirror gets fixed.')], { bye: '"They know the way!" says Mo. In the mirror the van starts to follow you. Then it does not.' }),
  E('mechanic', 'Zsofi, a mechanic', 'A van with everything', 'mechanic', 'person_van', { if: t => t.health < 72 },
    '"I heard you coming," says Zsofi, wiping her hands. "Since about ten minutes ago." Behind her the van is full of drawers.',
    [opt('fix', 'Let her fix it', 'tools', { coins: -14, health: 30 }, 'She taps one thing, turns another and frowns at a third until it behaves.'),
      opt('barter', 'Offer to hold things', 'clock', { time: 0.7, health: 16 }, 'You hold a lamp, two bolts, a sandwich and, at one point, Zsofi\'s glasses.'),
      bye('"Third gear!" she calls after you. It could be advice, or a goodbye.')]),
  E('sign', 'A road worker', 'Sign', 'sign', 'person', { minDepth: 2 },
    'A man in orange is standing next to a sign. The sign says SIGN. "It is a placeholder," he says. "They will tell me in spring."',
    [opt('idea', 'Suggest a word', 'talk', { photo: 'The sign that says SIGN', card: 'sign', coins: 7 }, 'You suggest "Hello". He gets the paint out at once. He has been waiting for anyone to say anything.'),
      opt('chat', 'Ask what is up the road', 'map', { tip: 1 }, 'He built half of it. The other half he describes with his hands.'),
      bye('He turns the sign round to face you. The back says SIGN too.')]),
  E('goat', 'A goat', 'The toll', 'goat', 'sheep', { regions: ['canyon', 'snow', 'meadow', 'coast'] },
    'A goat stands on the picnic table. It seems to be in charge of the lay-by. It looks at your pockets.',
    [opt('pay', 'Offer the sandwich', 'biscuit', { coins: 9, card: 'goat' }, 'It eats the sandwich, the paper and the rubber band. Then it steps aside. Under its hooves are the coins of earlier travellers.', { note: 'Costs one sandwich' }),
      { id: 'stare', label: 'Out-stare it', icon: 'question', note: 'Could go either way', roll: [
        { after: 'You win. The goat blinks, coughs up a tent peg and leaves you the table.', fx: { kit: 1, card: 'goat' } },
        { after: 'You lose. Everybody loses. While you were staring it ate your shopping list.', fx: { card: 'goat' } }] },
      bye('It watches until you are out of sight. So do you.')]),
  E('juggler', 'Teo', 'Four spanners', 'mechanic', 'person', { minDepth: 1 },
    'A man is juggling three spanners. "I had four," says Teo, looking up. You both wait. It does not come down.',
    [opt('look', 'Help him look', 'tools', { time: 0.3, kit: 1 }, 'It is in the tree. While you are up there you also find a frisbee and somebody\'s kite. Teo gives you his spare kit.'),
      opt('coin', 'Put something in the hat', 'coin', { coins: -5, boost: 'A good laugh' }, 'He does the one with the hammer. You will be telling people about that one.'),
      bye('Some way down the road, something goes clang behind you.')]),
  E('friend_glove', 'Your friend with the van', 'You forgot this', 'van', 'person_van', {},
    'A van you know very well, flashing its lights. "You left your other glove," says your friend. "I was only four valleys away."',
    [opt('hug', 'Say thank you properly', 'friend', { friend: 'the friend with the glove', moment: [6, 'Someone drove four valleys to bring you a glove.'] }, '"Any time," your friend says, and looks at the bike. "I mean that as an offer, not a wish."'),
      opt('fuel', 'Ask, since they are here, about petrol', 'fuel', { fuel: 35 }, '"I knew it," says your friend, already holding the can.')], { chain: true, bye: 'A glove flies past, thrown rather well, and lands in your lap.' }),

  // ---- Water
  E('fisherman', 'Old Piet', 'Nothing biting', 'fisherman', 'person', { regions: ['coast', 'pines', 'meadow'] },
    'Piet has been fishing here since Tuesday. So far he has caught a boot. "Good boot, though," he says.',
    [{ id: 'rod', label: 'Hold the rod for him', icon: 'fish', fx: { time: 0.5 }, note: 'Takes half an hour. Who knows.', roll: [
      { after: 'A tug! It is the other boot. Piet puts them both on and stands up like a new man.', fx: { coins: 24, card: 'boots', moment: [6, 'You caught the other boot.'] } },
      { after: 'A tug! It is a small tin box of coins, and a crab who thinks it is his. You split it three ways.', fx: { coins: 28 } },
      { after: 'Nothing. It is one of the nicest half hours of the day. Piet gives you his flask cup.', fx: { boost: 'Fisherman\'s tea', coins: 6 } }] },
    opt('buy', 'Buy the boot', 'coin', { coins: -3, card: 'boots', boost: 'A good laugh' }, '"Just the one?" says Piet. You say it is for a friend.'),
    bye('He raises the boot to you.')]),
  E('surfer', 'Kai, a surfer', 'Flat sea', 'camper', 'person_van', { regions: ['coast'] },
    'Kai sits on a van roof looking at a sea like a plate. "Tomorrow," Kai says. "I have said that for nine days. I could sell a board."',
    [opt('board', 'Take the board along', 'wave', { coins: -14, part: 'surfboard' }, 'You strap it on. You are now 40 cm wider and much more relaxed.', { if: t => !t.has('surfboard') }),
      opt('wax', 'Help wax the others', 'clock', { time: 0.6, coins: 20 }, 'Small circles, says Kai. It takes the time it takes. It takes about 35 minutes.'),
      opt('sit', 'Sit and look at the sea', 'view', { time: 0.4, health: 5, boost: 'Sea air' }, 'Neither of you says anything. A wave comes. It is a very small one, and you both nod.')], { bye: 'Kai waves without turning round, in case a wave comes.' }),
  E('lighthouse', 'Maren, a keeper', 'Red, white, red', 'painter', 'person', { regions: ['coast'], time: [7, 20.5] },
    'Maren is painting the lighthouse, and has run out. "White, red, white, red," she says. "And then a bit of me. Do you have ten minutes?"',
    [opt('paint', 'Do the low part', 'clock', { time: 0.6, coins: 24 }, 'You do the low part. It is a tall lighthouse, so there is a lot of low part.'),
      opt('up', 'Ask to see the top', 'view', { time: 0.4, tip: 1, photo: 'From the top of the lighthouse', card: 'lighthouse' }, '194 steps. From up there you can see your road, and the next one, and what is on it.'),
      bye('She waves the brush. It is not your fault you wear sand colour, and now a little red.')]),

  // ---- Woods and mountains
  E('mushrooms', 'Hedda', 'Do not eat the red ones', 'oldwoman', 'person', { regions: ['pines', 'autumn'] },
    'A woman comes out of the trees with a basket. "Forty years I pick here," says Hedda. "I have only been wrong twice, and one of those was a very interesting Wednesday."',
    [opt('soup', 'Buy a cup of soup', 'soup', { coins: -4, boost: 'Mushroom soup' }, 'You check with your eyes whether it is Wednesday. It is delicious.'),
      opt('ask', 'Ask what the forest says', 'map', { tip: 1 }, '"The forest says nothing," says Hedda. "But I walked past the road this morning." And she tells you.'),
      opt('help', 'Carry the basket to her door', 'bag', { time: 0.5, coins: 18 }, 'Her door is behind a tree you would have sworn was just a tree.')], { bye: 'Hedda looks at your bike, your boots and the sky. "Rain by Thursday," she says, to nobody.' }),
  E('owls', 'Sanne, a ranger', 'Shh', 'ranger', 'person', { regions: ['pines', 'autumn', 'snow'], time: [20.5, 5.5] },
    'A ranger with no torch puts one finger to her lips and points at the trees. "Owl," Sanne whispers. "Or a very calm pigeon. Switch off and listen?"',
    [opt('listen', 'Switch off and listen', 'moon', { time: 0.4, photo: 'An owl, probably', card: 'owl', moment: [7, 'You switched off the engine and heard an owl.'] }, 'Dark, resin, a ticking engine. Then: hoo. Sanne writes "1" in her book and shakes your hand without a sound.'),
      opt('road', 'Whisper: what is ahead?', 'map', { tip: 1 }, 'She draws it on your palm with one finger, bends and all.'),
      bye('You roll away as quietly as a Transalp can. The pigeon stays calm.')]),
  E('ranger', 'Ruben, a ranger', 'A branch across', 'ranger', 'person', { regions: ['pines', 'autumn', 'snow'] },
    'Ruben is looking at a tree that has decided to lie down. "It was the wind," he says. "Or its age. You reach a point." He holds out the other end of the saw.',
    [opt('saw', 'Take the other end', 'tools', { time: 0.5, coins: 14, health: 6 }, 'To me, to you, to me. Ruben puts a drop of saw oil on your chain, and it stops squeaking for the first time since you left.'),
      opt('ask', 'Ask what else is lying down', 'map', { tip: 1 }, 'He keeps a list. It is a long list, in pencil, with drawings.'),
      bye('He nods, puts the other end of the saw in a fork of a tree, and carries on alone. Clever.')]),
  E('snowvan', 'Ilse', 'Stuck to the axles', 'van', 'person_van', { regions: ['snow'] },
    'A van, up to its axles in snow, and Ilse, up to her knees. "It is a snow-clearing van," she says, before you can ask.',
    [opt('push', 'Push', 'walk', { time: 0.4, health: -2, part: 'thermos' }, 'It pops out like a tooth. Ilse gives you her second thermos. She is a woman with a second thermos.', { if: t => !t.has('thermos') }),
      opt('push2', 'Push', 'walk', { time: 0.4, health: -2, coins: 24 }, 'It pops out like a tooth. Ilse pays you from the official fund for snow.', { if: t => t.has('thermos') }),
      opt('dig', 'Dig with a cooking pot', 'clock', { time: 0.8, coins: 15, boost: 'Hot soup' }, 'It takes a while. When it is done she puts the pot on a stove and there is soup in it.'),
      bye('"It melts in May!" Ilse calls. She sounds fine about it.')]),
  E('snowman', 'Finn, 10', 'He needs a nose', 'boy', 'person', { regions: ['snow'], time: [7.5, 20] },
    'A boy and a very good snowman. The snowman has a scarf, a hat and a worried look. "He cannot smell anything," says Finn.',
    [opt('plug', 'Offer an old spark plug', 'tools', { photo: 'A snowman with a spark plug', card: 'snowman' }, 'It changes his whole face. He looks like somebody who knows about engines.', { note: 'Costs one old spark plug. A photo' }),
      opt('buy', 'Buy a carrot off Finn', 'coin', { coins: -2, boost: 'Hot chocolate' }, 'He had one all along. It was a business. Hot chocolate is included, to be fair to him.'),
      bye('The snowman watches you go. He looks a little less worried.')]),
  E('leaves', 'Ava, 8', 'The big pile', 'girl', 'person', { regions: ['autumn'], time: [7, 20] },
    'Someone has raked every leaf in the valley into one pile, and is standing next to it with a rake twice her size. "I made it to jump in," Ava says. "But you have a motorbike."',
    [opt('through', 'Ride through it', 'leaf', { photo: 'Leaves, everywhere', card: 'leaves', moment: [8, 'You rode through the biggest pile of leaves in Amber Valley.'] }, 'For a second the whole world is orange. Ava has both arms in the air. You find leaves in your jacket for days.'),
      opt('rake', 'Jump first, then help rake', 'clock', { time: 0.4, coins: 12 }, 'You jump. It is exactly as good as you remember. Her grandfather pays you for the raking, and she takes a percentage.'),
      bye('She looks at the pile, then at the road. There will be other motorbikes.')]),
  E('apples', 'An honesty box', 'Nobody here', 'sign', 'stall', { regions: ['autumn', 'meadow'] },
    'A table of apples and a tin with a slot. A card says: 3 COINS A BAG. I TRUST YOU. I CAN ALSO SEE YOU. There is nobody in sight.',
    [opt('pay', 'Pay for a bag', 'apple', { coins: -3, boost: 'Good apples' }, 'You wave at the hedge, just in case. The hedge waves back.'),
      opt('more', 'Pay far too much', 'coin', { coins: -10, boost: 'Good apples', later: { id: 'apple_note', in: 2 } }, 'Ten coins go in. Somewhere behind a wall, somebody says "Oh!"'),
      bye('You put your hands up so everyone can see. "No apples," you tell the hedge.')]),
  E('apple_note', 'Somebody\'s sister', 'You overpaid', 'oldwoman', 'person_van', {},
    '"Sand-coloured motorbike," says a woman, checking a note. "My brother watched you put ten in the tin. He has not stopped talking about it. He never talks."',
    [opt('can', 'Accept a can of petrol', 'can', { can: 1, moment: [5, 'You overpaid for apples, and it came back.'] }, 'She also gives you apples. You have so many apples now.'),
      opt('fix', 'Let her look at the bike', 'tools', { health: 22, moment: [5, 'You overpaid for apples, and it came back.'] }, 'She used to fix tractors. For twenty minutes she treats the Transalp as a small, polite tractor.')], { chain: true, bye: 'A small apple lands in your jacket pocket. She has a good arm, and she is not finished.' }),

  // ---- Canyon
  E('stones', 'Ravi', 'Eleven stones', 'hiker', 'person', { regions: ['canyon', 'coast', 'snow'] },
    'Ravi has balanced ten stones on top of each other and is holding the eleventh. He is not breathing. "You do it," he says without moving his lips.',
    [{ id: 'put', label: 'Place the stone', icon: 'rock', note: 'Could go either way', roll: [
      { after: 'It stays. A lizard climbs to the top and sits there like a small king.', fx: { photo: 'Eleven stones and a lizard', card: 'stones', coins: 8 } },
      { after: 'It stays. For four seconds. Ravi starts to laugh and cannot stop, and pays you for the best four seconds of his week.', fx: { coins: 16 } }] },
    opt('hold', 'Hold his jacket and say nothing', 'clock', { time: 0.3, boost: 'Deep calm' }, 'Eleven. Then twelve. When you ride on, you notice you are breathing slower too.'),
    bye('You coast past with the engine off. Ten stones still stand.')]),
  E('geologist', 'Dr. Amara', 'Heavy rocks', 'hiker', 'person', { regions: ['canyon', 'snow'] },
    'A woman with a hammer has two bags. One is lunch. "Both of them are rocks," admits Dr. Amara. "I got carried away. Could one go to a viewpoint? My colleague is waiting."',
    [opt('job', 'Take a bag of rocks', 'rock', { job: 'stones' }, 'Each one has a label. One label says "Nice."'),
      opt('learn', 'Ask how old the road is', 'talk', { time: 0.3, tip: 1 }, 'The road: sixty years. What is under it: two hundred million. What is on it today, she also knows, because she came that way.'),
      bye('She waves the hammer, thinks about how that looks, and waves the other hand.')]),
  E('water', 'Salma', 'Shade for sale', 'camper', 'stall', { regions: ['canyon'], time: [9, 19] },
    'One umbrella, two chairs, no other shade for a day in any direction. "Sitting is free," says Salma. "I charge for getting up."',
    [opt('sit', 'Sit', 'clock', { coins: -4, time: 0.4, health: 8, boost: 'Shade' }, 'The engine cools, you cool, somebody tops up the oil. Getting up is worth every coin.'),
      opt('story', 'Trade a story from the road', 'talk', { time: 0.4, coins: 12 }, t => `You tell the one about ${t.lastRegionName()}. She pays for the ending, so you give her a good one.`),
      bye('"You will think of this chair," says Salma. She is right.')]),
  E('stargazer', 'Professor Lim', 'Turn off your light', 'stars', 'person', { regions: ['canyon', 'snow', 'coast', 'meadow'], time: [21, 5], weather: ['clear', 'wind', 'cloudy'] },
    'A telescope beside the road, and a small voice: "Light, please!" You switch it off. The sky switches on. "There," says Professor Lim. "Better, isn\'t it?"',
    [opt('look', 'Look through the telescope', 'stars', { time: 0.4, photo: 'Saturn, wobbling', card: 'saturn', moment: [8, 'A professor showed you Saturn from a lay-by.'] }, 'A tiny yellow dot with ears. "Saturn," says the professor, as if introducing a cousin.'),
      opt('hold', 'Hold the notebook', 'clock', { time: 0.5, coins: 20 }, 'You write down numbers in the dark. Some of them are on your trousers.'),
      bye('You push the bike round the corner before you start it. "Thank you!" says the dark.')]),

  // ---- Weather
  E('fogwalker', 'Elin', 'Which way is it?', 'hiker', 'person', { weather: ['fog'] },
    'A lantern comes out of the fog, followed by Elin. "I have been following a light for an hour," she says. "It was yours, wasn\'t it. You have been riding in bends."',
    [opt('lead', 'Ride slowly in front of her', 'light', { fuel: -4, part: 'lantern' }, 'Walking pace, all the way to a door that was there all the time. "Take the lantern," says Elin. "I am going to stay in until summer."', { if: t => !t.has('lantern') }),
      opt('lead2', 'Ride slowly in front of her', 'light', { fuel: -4, coins: 24 }, 'Walking pace, all the way to a door that was there all the time. She pays you like a taxi, and tips.', { if: t => t.has('lantern') }),
      opt('wait', 'Wait together until it thins', 'cup', { time: 0.8, weather: 'cloudy', boost: 'Shared tea' }, 'You sit on a wall. Slowly there is a tree, then a hill, then a whole valley. "Oh," says Elin. "I live there."')], { bye: 'Her lantern follows you for a while, then it is a small moon, then it is fog.' }),
  E('rainhut', 'Casper', 'Room for one more', 'cyclist', 'person', { weather: ['rain'] },
    'A bus shelter in the pouring rain, with a man eating soup in it. He moves up. "It stops in twenty minutes," says Casper. "I have been saying that since noon."',
    [opt('wait', 'Sit the rain out', 'clock', { time: 0.8, weather: 'cloudy', boost: 'Soup' }, 'You talk about nothing much. Then it is quiet on the roof. "Told you," says Casper.', { note: 'Takes about 50 minutes, and the rain stops' }),
      opt('coat', 'Compare raincoats', 'rain', { coins: -10, part: 'raincoat' }, 'His is yellow, and better. He has two. "One to wear and one to sell," says Casper, who does this every time it rains.', { if: t => !t.has('raincoat') }),
      bye('He raises his spoon. You ride on, getting no wetter, as that is not possible.')]),
  E('windhat', 'Mr. Oduya', 'My hat', 'oldman', 'person', { weather: ['wind'] },
    'An old man points down the road with his stick. "My hat," says Mr. Oduya. "It went that way. It has been a good hat. It may be in the sea by now."',
    [opt('chase', 'Go after the hat', 'wind', { fuel: -4, coins: 22, moment: [6, 'You chased a hat, and caught it.'], card: 'hat' }, 'It gives you a good run: a gate, a hedge, a cow. The cow is wearing it. It suits the cow, but you explain.'),
      opt('lend', 'Lend him your scarf', 'heart', { boost: 'A warm feeling', tip: 1 }, 'He ties it on like a pirate and tells you what the wind has been doing further on.'),
      bye('A hundred metres on, a hat overtakes you.')]),
  E('dawn', 'Yara', 'Up early', 'camper', 'person', { time: [4.5, 8] },
    'A woman in a sleeping bag, standing up, with a mug. "You are up early," says Yara. "Or late. Either way you have not had coffee."',
    [opt('coffee', 'Have coffee', 'cup', { time: 0.3, boost: 'Dawn coffee', health: 4 }, 'You watch the light come down the hill, field by field, until it gets to your boots.'),
      opt('photo', 'Take a picture for her', 'photo', { photo: 'Someone else\'s sunrise', coins: 8 }, 'She holds the mug up like a trophy. She got out of a sleeping bag for this, so it is one.'),
      bye('She salutes with the mug, hopping a little to turn round.')]),
  E('bees', 'Ansel, a beekeeper', 'Please ride gently', 'farmer', 'person', { regions: ['meadow', 'autumn', 'coast'], time: [8, 19] },
    'A man in a white suit is speaking softly to a box. "They have moved house today," Ansel whispers. "They are a bit emotional."',
    [opt('honey', 'Buy a jar of honey', 'jam', { coins: -6, boost: 'Bread and honey', health: 3 }, 'You eat it with a finger. A small amount goes into a squeaky hinge, and that stops too.'),
      opt('carry', 'Help carry the last hive', 'clock', { time: 0.4, coins: 20 }, 'You have never walked so smoothly. "You are hired," says Ansel. One bee stays on your sleeve until the next bend.'),
      bye('You roll past in neutral, holding your breath. So do the bees.')]),

  // ---- Small things at stops
  S('cat', 'A cat', 'Your seat is taken', 'cat', 'A cat is asleep on your seat', ['cafe', 'garage', 'market', 'fuel', 'camp'],
    'The engine is warm, the seat is soft, and a cat has drawn its own conclusions.',
    [opt('wait', 'Wait until it is finished', 'cat', { time: 0.5, health: 5, card: 'cat' }, 'It wakes, stretches one leg at a time, and leaves. Somebody has cleaned your chain while you were both waiting.'),
      opt('swap', 'Offer your jacket instead', 'heart', { time: 0.1, coins: 7, card: 'cat' }, 'Accepted. The owner comes out, sees the cat in a motorbike jacket and laughs so much that he buys you lunch money.')]),
  S('stars', 'The sky', 'So many', 'stars', 'Lie on your back and look up', ['camp', 'view'],
    'No town for miles. It takes a minute, and then there are more and more of them, until there is hardly any dark left between.',
    [opt('count', 'Count them', 'stars', { time: 0.5, boost: 'A quiet head', card: 'stars', moment: [6, 'You counted 214 stars and then lost your place.'] }, 'You get to 214 and then a shooting star goes through the middle of the sum.'),
      opt('photo', 'Try to take a picture', 'photo', { photo: 'Black, with dots' }, 'It is black, with dots. You will know what it is.')], { when: { time: [20.5, 5.5], weather: ['clear', 'wind', 'cloudy'] } }),
  S('guestbook', 'The visitors\' book', 'Signed by many', 'letter', 'Read the visitors\' book', ['cafe', 'view', 'camp'],
    'The last entry says: "Lovely. Windy. Left my umbrella." The one before that says: "Found an umbrella!"',
    [opt('write', 'Write something', 'letter', { card: 'guestbook', coins: 5 }, t => `You write: "${t.km.toFixed(1)} km so far. Bike fine." You look at it, and underline "fine". There is a coin in the spine for the pen. You keep both honest and leave the pen.`),
      opt('read', 'Read about the road', 'map', { tip: 1 }, 'People write down everything. Between the weather and the cake there is news of what lies ahead.')]),
  S('chess', 'Mr. Pereira', 'White to move', 'oldman', 'A man is playing chess alone, and losing', ['cafe', 'market', 'camp'],
    'He turns the board, sighs, moves a knight, and turns it back. "He is very good today," says Mr. Pereira.',
    [{ id: 'play', label: 'Take over the other side', icon: 'cards', note: 'Takes half an hour. Winner gets a coin or two.', fx: { time: 0.5 }, roll: [
      { after: 'You win, somehow. He studies the board, then you, then shakes your hand with both of his. "Finally," he says. "Someone I can beat next time."', fx: { coins: 20 } },
      { after: 'You lose in nine moves. He is so happy that he pays for your petrol money anyway. "Beautiful," he says. "The way you left the queen there."', fx: { coins: 12 } }] },
    opt('hint', 'Point at the bishop', 'talk', { coins: 6 }, 'He looks. He looks again. "Check," he tells the empty chair, with great satisfaction, and slides you the price of a coffee.')]),
  S('paidfor', 'The person at the counter', 'Already paid for', 'baker', 'Someone has paid for your coffee', ['cafe'],
    '"A woman this morning paid for hers and for the next motorbike," says the person at the counter. "That is you. You are the next motorbike."',
    [opt('drink', 'Drink it', 'cup', { boost: 'A stranger\'s coffee' }, 'It tastes like any other coffee, and also not.'),
      opt('on', 'Drink it, and pay for the next', 'heart', { coins: -4, boost: 'A stranger\'s coffee', card: 'paidfor', later: { id: 'nextbike', in: 3 } }, 'They put a coin on the shelf next to a small drawing of a motorbike. The line of drawings goes all the way round the room.')]),
  E('nextbike', 'Sunny, a rider', 'The next motorbike', 'rider', 'person_bike', {},
    '"Sand-coloured. Green stripes," says a rider you have never met. "They described you at the café. I was the next motorbike."',
    [opt('thanks', 'Say it was nothing', 'gift', { kit: 1, coins: 12, moment: [6, 'You were thanked by the next motorbike.'] }, '"It was a coffee on a wet Tuesday," says Sunny. "That is not nothing." There is a repair kit in it for you, and pie money.'),
      opt('ride', 'Ask what is ahead', 'map', { tip: 1, coins: 12 }, 'Sunny came that way an hour ago, and has a rider\'s memory: every pothole, no village names.')], { chain: true, bye: 'Sunny taps two fingers on the helmet. You do it back. That was it, and it was enough.' }),
  S('radio', 'Two mechanics', 'What is this song called?', 'mechanic', 'Two mechanics are arguing about a song', ['garage', 'fuel'],
    'The radio is playing something with a lot of saxophone. "It is the one from the film," says one. "It is not," says the other. They both look at you.',
    [opt('know', 'Say it with confidence', 'music', { health: 9 }, 'You name a song. It is wrong, but so confidently wrong that they both have to sit down. Then they adjust your brakes for nothing.'),
      opt('hum', 'Hum along', 'music', { coins: 6, boost: 'A tune in your head' }, 'By the second chorus there are three of you. The till drawer opens by itself, for effect.')]),
  S('glove', 'A glove on a post', 'Waving', 'sign', 'A lost glove on a post is waving at you', ['fuel', 'view', 'market', 'camp'],
    'Someone found a glove and put it on a fence post, fingers up, the way people do. It is a left one, and rather good.',
    [opt('high', 'Give it a high five', 'hand', { boost: 'A silly grin', card: 'glove' }, 'Nobody saw. No, one person saw. They come over and do it as well.'),
      opt('peek', 'Check for a name', 'coin', { coins: 11 }, 'Inside: a note. "If you looked in here you are the kind of person who would have given it back. Have a coffee." And coins.')]),
  S('fire', 'The people at the fire', 'One log free', 'campfire', 'There is space on a log by the fire', ['camp'],
    'Six people, a fire, and a potato each. Someone moves up without stopping the story, which is about a horse.',
    [opt('listen', 'Take the log and the potato', 'fire', { time: 0.6, boost: 'A hot potato', health: 4 }, 'The horse turns out to have been a different horse. Everyone had guessed except you.'),
      opt('tell', 'Tell one of your own', 'talk', { time: 0.6, coins: 16, moment: [4, 'You told a story at a fire, and someone asked for it again.'] }, t => `You tell them about ${t.lastRegionName()}. You leave out the boring bits and add a goat. Somebody passes a hat round.`)], { when: { time: [17.5, 5] } }),
  S('seller', 'A man with a coat', 'Spoons', 'mechanic', 'A man here has a coat full of something', ['market', 'fuel'],
    '"Spoons," he says quietly. The coat is lined with them, on little hooks. "All legal. I just like the coat."',
    [opt('spoon', 'Buy a spoon', 'coin', { coins: -5, kit: 1 }, 'It turns out to be a very good tyre lever. He knew. He gives you a look that says he knew.'),
      opt('show', 'Show him your pockets', 'talk', { coins: 6 }, 'He admires the one with the zip. He buys the lint, "for a friend".')]),
  S('umbrella', 'An umbrella', 'Left behind', 'letter', 'There is an umbrella here with a note on it', ['view', 'cafe', 'fuel'],
    '"To whoever found my umbrella: keep it until it stops raining, then pass it on." Below it are nineteen signatures.',
    [opt('sign', 'Sign as number twenty', 'letter', { weather: 'cloudy', boost: 'Dry shoulders', card: 'umbrella' }, 'You stand under it. By the time you have signed, the rain is nearly over, which is how it always goes, says number twelve.'),
      opt('leave', 'Leave it for someone wetter', 'heart', { coins: 9 }, 'That is not possible, but it is a kind thought. A wet person by the door buys you a tea and gives you the change.')], { when: { weather: ['rain'] } }),
  S('stamp', 'A child with a stamp', 'Passport control', 'girl', 'A child wants to see your passport', ['cafe', 'market', 'camp', 'view'],
    'She sits behind an upturned bucket with a potato stamp and a serious face. "Reason for travel?" she asks.',
    [opt('far', '"To get a little further"', 'stamp', { card: 'passport', coins: 5 }, t => `She thinks about it, then stamps your hand. It is a fish. "Welcome to ${REGION[t.spec.region]}," she says. "Change is two coins. No, five."`),
      opt('pie', '"Pie"', 'biscuit', { boost: 'Official pie' }, '"Correct," she says, and points. There is, in fact, pie.')]),
];
export const ENCOUNTER = Object.fromEntries(ENCOUNTERS.map(e => [e.id, e]));
export const bodyOf = id => ENCOUNTER[id]?.body || 'person';

const inHours = ([a, b], h) => (a <= b ? h >= a && h <= b : h >= a || h <= b);
export function fits(e, trip, spec, hour, weather) {
  const w = e.when || {};
  return !(w.regions && !w.regions.includes(spec.region)) && !(w.weather && !w.weather.includes(weather)) && !(w.time && !inHours(w.time, hour))
    && !(w.minDepth && spec.depth < w.minDepth) && !(w.if && !w.if(trip));
}

// Who stands along the two roads of a fork. Old acquaintances first (on both roads, so you do not miss them).
export function placeMeets(trip, specs, rng, hourAt) {
  trip.later = trip.later.filter(l => (l.shown || 0) < 3);   // missed three times: they had places to be
  const due = trip.later.filter(l => !l.stop && l.depth <= specs[0].depth && !trip.spec?.meets.includes(l.id)).sort((a, b) => (a.shown || 0) - (b.shown || 0))[0];
  if (due) due.shown = (due.shown || 0) + 1;
  const used = new Set(trip.met);
  for (const s of specs) {
    s.meets = [];
    if (due) s.meets.push(due.id);
    const hour = hourAt(s), chance = due ? 0.12 : s.length > 2200 ? 0.74 : 0.6;
    if (!rng.chance(chance)) continue;
    const table = {};
    for (const e of ENCOUNTERS) {
      if (e.where !== 'road' || e.chain || used.has(e.id) || (trip.seenAt[e.id] ?? -9) > s.depth - 4 || !fits(e, trip, s, hour, s.weather)) continue;
      const w = e.when || {};                       // the more particular, the more likely when it does fit
      table[e.id] = 1 + (w.regions && w.regions.length < 4 ? 0.8 : 0) + (w.time && inHours([20, 6], hour) ? 1.5 : 0) + (w.weather ? 2.5 : 0) + (w.if ? 1 : 0);
    }
    const id = rng.weighted(table);
    if (id) { s.meets.push(id); used.add(id); trip.seenAt[id] = s.depth; }
  }
}
export function stopEvent(trip, rng, kind) {       // one small thing at a stop, or null
  const due = trip.later.find(l => l.stop && l.depth <= trip.depth);
  if (due) return due.id;
  if (!rng.chance(0.36)) return null;
  const list = ENCOUNTERS.filter(e => e.where === 'stop' && !e.chain && e.when.stops.includes(kind) && !trip.met.includes(e.id) && fits(e, trip, trip.spec, trip.time, trip.weather));
  return list.length ? rng.pick(list).id : null;
}
