---
title: "Post-Quantum Roadmap Update"
slug: post-quantum-roadmap-update
date: 2026-12-03
tags: [cryptomator, encryption]

summary: "We are no longer waiting for the final RFCs before bringing post-quantum cryptography to Cryptomator Hub. Here is what has changed since our roadmap from July 2025 and what comes next."

ogimage:
  relsrc: /img/blog/cryptobot-xwing-bg.png
  width: 1480
  height: 832
---

Cryptomator is already quantum-secure, because it uses only symmetric encryption with AES-256. For **Cryptomator Hub**, [our roadmap to post-quantum cryptography](/blog/2025/07/24/post-quantum-roadmap/) from July 2025 set the course: the key exchange moves to **X-Wing** and **HPKE**, and a new vault format brings key rotation and cipher agility. That vault format is now final and already integrated into most of our libraries and projects.

One point of the roadmap is changing now: we wanted to start migrating the key exchange only once the underlying standards had been finalized. **We are no longer waiting for that.** This post explains why and what happens next.

## What Changed

Recent progress in AI has changed the picture. AI companies have shared findings with US authorities that affect the security of some cryptographic methods in use today. The details of these findings have not been published. Either way, the risk to established cryptography no longer depends on quantum computers alone.

There is currently **no immediate and widespread threat** to the cryptography in everyday use, including the algorithms that we use. But the timelines assumed so far may have to be shortened considerably if AI makes further major advances. Security agencies such as the [NSA](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) and the German [BSI](https://www.bsi.bund.de/DE/Service-Navi/Presse/Pressemitteilungen/Presse2026/261203_Umstieg_quantensichere_Kryptografie.html) therefore recommend a swift move to post-quantum cryptography.

Our conclusion: there is no cause for alarm, and there is no longer a good reason to wait. How we arrived at this and what it means for our roadmap is explained in the sections below.

## What We Are Changing

The original roadmap named the building blocks for Cryptomator Hub: **X-Wing**, a hybrid that combines the post-quantum algorithm ML-KEM with a traditional one, used through **HPKE** inside **JWE**. Step 3 of the roadmap said that we wanted to start the migration "as soon as the standards are finalized".

The specifications involved are still IETF drafts. **We will no longer wait for them to become final RFCs.** Instead, we are implementing against the current drafts of X-Wing and the JOSE HPKE specification.

There are two reasons for this:

- **The drafts are stable.** Back in 2025, the X-Wing authors told us that no changes were planned or expected. We do not expect anything substantial to change before final publication.
- **The balance has shifted.** With the new assessments, bringing post-quantum protection to Cryptomator Hub earlier outweighs the remaining risk of a late change to a draft.

The principles of the original roadmap stay in place. We keep building on **publicly specified, peer-reviewed algorithms** and do not design cryptography of our own. And we keep relying on a **post-quantum/traditional hybrid**, so that the result is no weaker than today's encryption even if a flaw were found in one of the new algorithms.

## What Comes Next

- **A post-quantum beta.** The next step is a beta with post-quantum cryptography. Initially, it will apply to **newly created vaults** only.
- **A migration strategy for existing data.** In parallel, we are working on how existing vaults will be migrated. We will share the details in a separate post.

## Where Things Stand Today

### Unified Vault Format

The roadmap also announced a new vault format, developed together with the developers of Cyberduck, gocryptfs, and rclone. This [Unified Vault Format](https://github.com/encryption-alliance/unified-vault-format) is the basis for key rotation and for cipher agility, meaning the ability to switch algorithms when necessary.

**The standard is now final.** It is already integrated into most of our libraries and projects, and we are currently integrating it into the remaining ones.

### Cryptomator

Nothing changes here: **Cryptomator is already quantum-secure.** It uses only symmetric encryption with AES-256, and a key space of that size withstands attacks by quantum computers as well.

### Cryptomator Hub

Cryptomator Hub uses asymmetric cryptography to exchange keys. This is the part that will be migrated, as described above. **No action is required** from Hub users or administrators at this point. We will announce the beta and the migration path here on the blog.

👉 For the background on how quantum computers weaken ciphers and why we chose X-Wing and HPKE, read the original post: [Our Roadmap to Post-Quantum Cryptography](/blog/2025/07/24/post-quantum-roadmap/)
