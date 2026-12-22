# Klaviyo tag for Google Tag Manager Server Side

Klaviyo Tag for the Google Tag Manager server container allows you to add new users, send events and parameters from your site to Klaviyo. 
Klaviyo tag for sGTM communicates directly with Klaviyo API and allows adding contacts using sGTM that was previously possible only through the backend integration.

### Getting started

1. Add [Klaviyo tag to the server Google Tag Manager](https://tagmanager.google.com/gallery/#/owners/stape-io/templates/klaviyo-tag) from the template gallery.
2. Add Klaviyo Public API Key.
3. Select the action type you want to track.
4. Add contact email, event and contact properties.

A more detailed description of [how to set up the Klaviyo tag in the sGTM](https://stape.io/integrate-klaviyo-with-your-website-using-google-tag-manager-server-container/) can be found at this link.

#### Supported events

- Add a new contact to Klaviyo
- Update an existing contact information
- Track contact activity on-site
- Send events and parameters
- Add a contact to a list, with or without subscribing them to marketing

#### Required API key scopes

| Action | Scopes |
| --- | --- |
| **Active on Site**, **Event** | `events:write` |
| **Subscribe and Add to List** | `lists:write`, `profiles:write`, `subscriptions:write` |
| **Add to List (without subscribing)** | `lists:write`, `profiles:write`, and `profiles:read` if the Klaviyo User ID is not provided |
| **Create or Update Profile** | `profiles:write` |

#### Adding contacts to a list

| Action | Adds to the list | Changes marketing consent | Required identifier |
| --- | --- | --- | --- |
| **Subscribe and Add to List** | Yes | Yes, subscribes to email and/or SMS marketing | Email and/or Phone |
| **Add to List (without subscribing)** | Yes | No | Klaviyo User ID (Profile ID), Email, Phone, External ID or Klaviyo Exchange ID (`_kx`) of an existing profile |

**Add to List (without subscribing)** uses the first available identifier, in the order above. When the Klaviyo User ID is not provided, the tag looks it up with an extra API request, which requires the `profiles:read` scope in the Private API Key. If no profile matches, the tag fails and nothing is created.

**Subscribe and Add to List** was previously named **Add to List**. Existing tags keep their settings and send the same requests. The only difference is that tags with Optimistic Scenario enabled now fail, instead of reporting success, when required data is missing and no request is sent. This also applies to **Event** and **Active on Site**.

## Open Source

Klaviyo Tag for GTM Server Side is developed and maintained by [Stape Team](https://stape.io/) under the Apache 2.0 license.

### GTM Gallery Status
🟢 [Listed](https://tagmanager.google.com/gallery/#/owners/stape-io/templates/klaviyo-tag)
