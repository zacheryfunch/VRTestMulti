# VR Hello

A tiny VR room where two (or more) headsets meet up and wave at each other. Works in the Meta Quest browser on Quest 1 and Quest 2, no app install, no server of our own.

**Play:** https://zacheryfunch.github.io/VRTestMulti/

- Open the link in the **Quest browser** on each headset
- Use the **same room code** on every headset (default `HOME`), pick a name and colour
- Press **Enter VR**
- Left thumbstick walks, right thumbstick turns
- Touch hands with someone for a high five (buzz + sparkles)
- No headset? "Look around" works on a computer or phone too (drag to look, WASD to walk)

Headsets find each other through free public networks (via [Trystero](https://github.com/dmotz/trystero)), then talk directly. 3D by [three.js](https://threejs.org).

To rebuild `index.html` after editing `src/`: `npm install` then `node build.mjs`.
