---
title: "Encrypting Microsoft 365: Who Holds the Keys?"
slug: microsoft-365-encryption
date: 2026-12-10
tags: [cryptomator, hub]

summary: "Microsoft 365 is where most companies keep their most sensitive files. But who holds the keys? Why OneDrive and SharePoint need client-side encryption and how Cryptomator Hub adds it without switching storage providers."

ogimage:
  relsrc: /img/blog/microsoft-365-encryption.png
  width: 1200
  height: 675
---

Microsoft 365 is the backbone of everyday work in most companies. Contracts, payroll, product roadmaps, and board minutes almost always end up in **OneDrive** or **SharePoint** sooner or later. That is convenient, but it raises a question many companies have rarely asked. **Who actually holds the keys to this data?**

This article explains what Microsoft's built-in encryption does and where its limits are, why US law and European regulation like **NIS-2** make this question more pressing, and how [**Cryptomator Hub**](/for-teams/) adds a layer of **client-side encryption** to Microsoft 365 without requiring employees to give up familiar tools.

<figure class="text-center">
  <img class="inline-block rounded-sm" src="/img/blog/microsoft-365-encryption.png" alt="Encrypting OneDrive and SharePoint: Why Microsoft 365 Needs an Extra Layer of Security" />
</figure>

## Microsoft 365 as the Central Store of Corporate Knowledge

For many organizations, Microsoft 365 is not one tool among many but *the* workplace. Personal files live in **OneDrive**, team and project files in **SharePoint**, and every file shared in a **Teams** channel ends up in SharePoint as well. In practice, the security of Microsoft 365 storage is therefore **the security of almost all of a company's knowledge.**

This does not mean that Microsoft 365 is "insecure". Microsoft invests heavily in security. The decisive question is a different one, namely that of **control**. And control starts with the key.

## What Microsoft Encrypts and Who Holds the Key

Microsoft encrypts customer data **in transit** and **at rest**. This protects against certain risks, such as a stolen hard drive from a data center. However, it is **server-side encryption**, where Microsoft manages the keys. Whoever controls the keys can decrypt the data. This includes:

- **the provider itself**, for example when it is legally compelled to hand over data,
- **administrators** with the corresponding permissions,
- **attackers** who compromise an account or exploit a vulnerability.

The last risk is not theoretical. In 2023, attackers stole a Microsoft signing key and used it to access email accounts of government agencies. In 2025, a [**design flaw in the OneDrive File Picker**](/blog/2025/10/17/onedrive-security-breach/) allowed third-party apps to access considerably more files than intended.

For higher requirements, Microsoft offers options such as **Customer Key** and **Double Key Encryption**. With Customer Key, the company supplies the root keys, but Microsoft's services still decrypt the data to process it. Double Key Encryption keeps one key with the company, but it requires premium licensing, is complex to set up, and is designed for a small set of specially labeled documents, many of which then lose features anyway.

**Encryption without control over the keys is therefore a promise, not a guarantee.**

## Data Center in Frankfurt? US Law Still Applies

With the **EU Data Boundary**, Microsoft stores and processes customer data within the EU. That helps with latency and GDPR documentation, but it does not change one fact. **Microsoft is a US company and subject to US law.**

- **The CLOUD Act (2018)** allows US authorities to compel US providers to hand over data in their "possession, custody, or control", **regardless of where in the world it is stored**.
- In June 2025, Microsoft France's director of public and legal affairs was asked under oath before the French Senate whether he could guarantee that French citizens' data would never be passed on to US authorities without French consent. His answer, according to The Register: [**"No, I cannot guarantee that."**](https://www.theregister.com/2025/07/25/microsoft_admits_it_cannot_guarantee/)
- **FISA Section 702** gives US intelligence agencies another instrument aimed at the data of non-US persons held by US providers. Its reauthorization has been politically contested in Washington since early 2026. This does not change the underlying problem.
- The legal basis for transfers to the US, the **EU-US Data Privacy Framework**, was upheld at first instance in 2025, but an appeal is pending before the Court of Justice of the European Union. Its predecessors, Safe Harbor and Privacy Shield, were both declared invalid.

None of this means that Microsoft will hand over corporate data tomorrow. It does mean, however, that **the protection of this data depends on political developments over which companies have little influence.**

Client-side encryption changes this situation. If files are encrypted **before** they reach the cloud, any data request only ever obtains **unreadable, encrypted data**. Microsoft can only hand over what it holds itself, and the keys are not part of that.

## NIS-2: Encryption Is No Longer Optional

At the same time, European regulation is raising the bar. With the **NIS-2 directive**, far more companies than before are subject to binding cybersecurity requirements. In Germany, the implementing law has been in force since December 2025 without a transition period.

Three points are particularly relevant:

- The required risk management measures **explicitly include policies on the use of cryptography and, where appropriate, encryption** (Art. 21).
- **Supply chain security** is also one of the obligations, and that includes the cloud provider.
- **Management is directly responsible.** Executives must approve and oversee the measures and can be held personally liable.

The [**GDPR**](/compliance/gdpr/) points in the same direction. Art. 32 names encryption as an appropriate technical measure. If encrypted data is affected by a breach, the obligation to notify each affected person individually may also not apply (Art. 34), since the data is unreadable to unauthorized parties.

**No single tool achieves NIS-2 compliance on its own.** Cryptomator Hub does, however, help implement key requirements such as encryption, access control, and traceability right where most sensitive corporate data already resides.

## How Microsoft 365 Works With Cryptomator Hub

The approach is simple. **Microsoft 365 stays in place and is complemented by a layer of security that the company controls itself.** Employees continue to work with OneDrive and SharePoint as usual. Cryptomator Hub ensures that sensitive files are encrypted before they get there.

- **Vaults in OneDrive or SharePoint:** A Cryptomator vault is a folder in OneDrive or in a SharePoint library that is synced to users' devices. Files are encrypted **on the device** before they are synced. Microsoft only ever sees encrypted files with encrypted file names.
- **Access without shared passwords:** Vaults are assigned to users and groups in Cryptomator Hub. Passwords or keys do not have to be passed on. Thanks to **zero-knowledge** key management, not even the Hub operator can access the data.
- **Existing identities:** Hub connects to **Entra ID** (as well as Active Directory or Okta) via Keycloak. Employees sign in with their existing accounts, and established onboarding and offboarding processes remain in place.
- **Revoke access instantly:** When someone leaves the team or a device is lost, access is revoked centrally in Hub.
- **Audit log and device management:** Security-relevant events are recorded. This supports internal audits and the documentation of NIS-2 measures.
- **Flexible hosting:** Hub is available **managed** in an ISO/IEC 27001-certified EU data center or **self-hosted** on the company's own infrastructure. Like all Cryptomator products, Hub is **open source for full transparency**.

<video controls preload="none" poster="https://static.cryptomator.org/blog/hub-365-quick-introduction.png" class="w-full h-auto rounded-lg shadow-lg">
  <source src="https://static.cryptomator.org/blog/hub-365-quick-introduction.mp4" type="video/mp4">
</video>

## Microsoft 365 With and Without Cryptomator Hub

| | Microsoft 365 alone | Microsoft 365 + Cryptomator Hub |
|---|---|---|
| Type of encryption | Server-side | Client-side, end-to-end |
| Who holds the keys? | Microsoft | The company |
| Can the provider read the files? | Technically, yes | No, only encrypted data |
| Data requests under the CLOUD Act | Readable data can be handed over | Only encrypted data |
| Access management | Microsoft 365 permissions | Additional vault access via Hub, with users and groups from Entra ID |
| Copilot and search | Index all content users have access to | Can't read vault contents |
| Browser editing and co-authoring | ✓ | Not for files inside vaults |
| Migration effort | – | No change of provider; sensitive files are moved into a vault in the existing OneDrive or SharePoint |

## Conclusion

Microsoft 365 will continue to be used in most companies. However, the more critical the data, the less companies should rely on someone else's keys, someone else's jurisdiction, and someone else's promises. **Client-side encryption returns control to the company.**

Cryptomator Hub adds exactly this layer to OneDrive and SharePoint, without switching storage providers, without shared passwords, and with the familiar desktop apps.

## Try Cryptomator Hub With Microsoft 365

A free 30-day trial instance of **Cryptomator Hub Managed** makes it possible to evaluate how Cryptomator Hub fits into an existing Microsoft 365 environment. The trial instance can be requested online. We take care of operations, so no separate installation or hosting is required.

[**Request your trial instance now**](/hub/managed/)
