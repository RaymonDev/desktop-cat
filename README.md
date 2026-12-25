# Desktop Cat

A cozy little cat that lives on your desktop. It walks along the taskbar, jumps on top of your windows, rides them when you drag them, naps, plays, sits down to watch you work, hunts your cursor, and now and then pushes a mug off the edge while looking you in the eye.

It only runs when you open it. It never starts with the computer.

## Install it

These links always give you the [latest release](https://github.com/RaymonDev/desktop-cat/releases/latest):

| System | Download |
| --- | --- |
| Windows 10 and 11 | [Desktop-Cat-Setup.exe](https://github.com/RaymonDev/desktop-cat/releases/latest/download/Desktop-Cat-Setup.exe) |
| Mac with Apple chip | [Desktop-Cat-mac-arm64.dmg](https://github.com/RaymonDev/desktop-cat/releases/latest/download/Desktop-Cat-mac-arm64.dmg) |
| Mac with Intel chip | [Desktop-Cat-mac-x64.dmg](https://github.com/RaymonDev/desktop-cat/releases/latest/download/Desktop-Cat-mac-x64.dmg) |
| Ubuntu, Debian, Mint | [Desktop-Cat-linux.deb](https://github.com/RaymonDev/desktop-cat/releases/latest/download/Desktop-Cat-linux.deb) |
| Other Linux | [Desktop-Cat-linux.AppImage](https://github.com/RaymonDev/desktop-cat/releases/latest/download/Desktop-Cat-linux.AppImage) |

The app is not signed with a paid certificate, so the first time your system will warn you. If you would rather not trust a stranger's program, [build it yourself](#build).

- **Windows**: in the SmartScreen warning, **More info → Run anyway**. It installs for your user only, without admin rights. To open it, press the Windows key, type **Desktop Cat** and press Enter. Uninstall it from Windows Settings.
- **macOS**: drag the cat to Applications and open it. When macOS refuses, go to **System Settings → Privacy & Security → Open Anyway**.
- **Linux**: install the .deb, or make the .AppImage executable and open it. An X11 session works best: on Wayland the cat may not notice the cursor.

The cat was born on Windows. The Mac and Linux versions are new and little tested, and there it lives on the floor: it can't climb on windows, move icons or hide by itself from a fullscreen app yet.

## Play

| Do this | And the cat |
| --- | --- |
| Stroke it with the cursor (no click) | purrs, and rolls over if you keep going |
| Click it | says something |
| Drag it | hangs from your hand; let go to drop or throw it |
| Wiggle the cursor next to it | stalks it, wiggles its bum and pounces |
| Drag the yarn ball | chases it when you throw it |
| Right-click it | opens the menu: games, toys, coats, outfits, size, name, sex, settings |
| Press `Ctrl+Alt+C` | comes running to your cursor |

Three games, all in the menu:

- **Feathers**: a feather wand hangs from your cursor. Swing it, let the cat catch it, pull to get it back. Leave the mouse still to put it away.
- **Treats**: take a treat out of the jar and throw it, or hold it up and the cat stands and begs.
- **Peekaboo**: hide-and-seek. Only the ears stick out, behind the taskbar or one of your windows. Click to find it, three times.

**A friend for company**, a switch in the same menu, brings a second cat with its own name, coat and outfit. They touch noses, groom each other, play tag, box without claws and sleep in a heap. They play football with the yarn ball, hunt the same butterfly, play hide-and-seek, ambush each other and walk the taskbar side by side.

They also notice each other. When one gets the zoomies the other joins the chase, a mug pushed off the edge gets a witness, a cat in a box gets its box patted (and sometimes stolen), and petting one can make the other jealous. The friend is always the same cat: switch it off and on again and it comes back with its name, coat and outfit. The menu you get belongs to the cat you right-click.

With several monitors, the cat walks, leaps or drops from one to the next, and you can carry it across.

To say goodbye, use **Bye for now** in its menu or the tray icon.

## For work

- While you work it sometimes sits beside your cursor and watches: its eyes follow the cursor, or read along as you type. If you stop for a while, it checks on you.
- When it hunts the cursor it never moves it, and your clicks go through the cat until it is done.
- Clicks pass straight through everything except the cat, its toys and its menu, and it never takes keyboard focus unless you open the menu.
- It hides by itself when an app goes fullscreen.
- **Invisible on screen share** keeps it on your screen but out of calls and recordings.
- The tray icon hides it instantly.
- It may slide a desktop icon around. Icons go back when it leaves, or when you choose **Tidy my icons**. You can turn this off.
- It reads window positions, never titles or contents. It notices *that* you are typing from the time of the last input, never which keys. It makes no network requests.

## Build

```
npm install
npm start          # run from source
npm run package    # Windows: dist/Desktop Cat, a folder you can just run
npm run installer  # the installers for the system you are on, in dist
```

Every push to `main` builds, installs and opens the cat on Windows, macOS and Linux, and then publishes the installers as the latest release. The last number of the version goes up by itself. To start a new series, such as 1.2, change `version` in `package.json`.

The art is drawn in code in `src/renderer/cat-art.js`, movement is in `cat.js`, behaviour is in `world.js`, the games are in `games.js` what two cats do together is in `duo.js`, and how one answers what the other is doing is in `notice.js`. Sound sources are in [CREDITS.md](CREDITS.md).
