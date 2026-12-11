# Recording the demo voice notes

The demo house needs six short voice notes. The product promises that every
voice is a real recording, so these must be spoken by real people. Do not
use text-to-speech or a voice changer.

**Needed by Dec 28**, before the video is recorded.

## Who can record

Anyone who agrees to have their voice published in the live demo, the public
repository and the video. Three or four different voices are enough: one
older woman for Teta Aida if possible, one man, one or two younger people.
The demo family is invented, so the speakers are reading a part. Ask each
speaker and keep their yes in writing (a message is fine).

## How to record

*   Use a phone's built-in voice recorder, in a quiet room, phone about 20 cm
    from the mouth.
*   Speak the way you would tell it to a cousin. Small changes of wording are
    welcome; send the final wording so the caption can match.
*   Arabic is preferred (the captions exist in both languages). English also
    works.
*   Keep each clip under 30 seconds and under 1 MB.
*   Export as M4A (AAC). iPhone Voice Memos already does. On Android, pick
    M4A or AAC in the recorder's settings.

## The six clips

Save each file under `public/demo/audio/` with exactly this name.

| File | Speaker | Room | About |
|---|---|---|---|
| `aida-kitchen.m4a` | Teta Aida | Kitchen | 21 s |
| `aida-pantry.m4a` | Teta Aida | Pantry | 18 s |
| `aida-bedroom.m4a` | Teta Aida | Teta's bedroom | 19 s |
| `hany-salon.m4a` | Uncle Hany | The salon | 24 s |
| `karim-children.m4a` | Karim | The children's room | 16 s |
| `laila-hall.m4a` | Laila | Entrance hall | 12 s |

### aida-kitchen

> كنت بطحن الحبهان بإيدي، تلات حبات على كل معلقة بن. جدكم كان يعرف من على
> السلم إذا كنت حطيت الكنكة على النار ولا لسه.

I ground the cardamom myself, three pods for every spoon of coffee. Your
grandfather could tell from the stairs whether I had started the pot.

### aida-pantry

> الكرار ماكانش فيه شباك، فكان يفضل طراوة حتى في أغسطس. مربى المشمش على الرف
> اللي فوق، وصفيحة السمنة تحتها، والمفتاح في جيب المريلة.

The pantry had no window, so it stayed cool even in August. Apricot jam on
the top shelf, the tin of ghee below it, and the key in my apron pocket.

### aida-bedroom

> مكنة الخياطة بتاعتي كانت تحت الشباك، سودا بدواسة. فصلت عليها كل فساتين
> العيد، والستاير كمان.

My sewing machine stood under the window, a black one with a foot pedal. I
made every Eid dress on it, and the curtains too.

### hany-salon

> الراديو كان على الرف اللي جنب الشباك. أول خميس في الشهر بابا يعلي الصوت على
> أم كلثوم، وممنوع حد فينا يتكلم لحد ما تخلص.

The radio stood on the shelf beside the window. On the first Thursday of the
month Baba turned it up for Umm Kulthum and we were not allowed to speak
until she finished.

### karim-children

> سريرين لازقين في بعض لأربع ولاد عم. كنا ننام عليهم بالعرض، واللي ييجي نصيبه
> في الفتحة اللي في النص يفضل يشتكي طول الليل.

Two beds pushed together for four cousins. We slept across them sideways,
and whoever got the crack in the middle complained all night.

### laila-hall

> بلاط الصالة كان أبيض وأسود زي رقعة الشطرنج. كنت أنط لحد المطبخ على الأبيض
> بس.

The hall tiles were black and white, like a chessboard. I hopped to the
kitchen on the white ones only.

## After recording

1.  Put the six files in `public/demo/audio/`.
2.  In `src/demo/house.ts`, change each file's entry in `demoMedia` from
    `"pending"` to `"ready"`, and set each pin's `durationSec` to the real
    length.
3.  Run `npm run check`. The demo test fails if a file marked ready is
    missing.
4.  Do not play any music in the background of a clip: the competition does
    not allow copyrighted music in the video.
