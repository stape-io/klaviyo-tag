const fromBase64 = require('fromBase64');
const getAllEventData = require('getAllEventData');
const getCookieValues = require('getCookieValues');
const getRemoteAddress = require('getRemoteAddress');
const getRequestHeader = require('getRequestHeader');
const getTimestampMillis = require('getTimestampMillis');
const getType = require('getType');
const JSON = require('JSON');
const logToConsole = require('logToConsole');
const makeInteger = require('makeInteger');
const makeString = require('makeString');
const parseUrl = require('parseUrl');
const sendHttpRequest = require('sendHttpRequest');
const setCookie = require('setCookie');

/*==============================================================================
==============================================================================*/

const API_VERSION = '2026-10-15';
const eventData = getAllEventData();

if (shouldExitEarly(data, eventData)) return;

const actionTypes = {
  ADD_TO_LIST: 'addToList',
  EVENT: 'event',
  ACTIVE_ON_SITE: 'active_on_site',
  CREATE_OR_UPDATE_PROFILE: 'createOrUpdateProfile'
};

switch (data.type) {
  case actionTypes.ADD_TO_LIST:
    addToList();
    break;
  case actionTypes.EVENT:
  case actionTypes.ACTIVE_ON_SITE:
    sendEvent();
    break;
  case actionTypes.CREATE_OR_UPDATE_PROFILE:
    createOrUpdateProfile();
    break;
}

if (data.useOptimisticScenario) {
  data.gtmOnSuccess();
}

/*==============================================================================
  Vendor related functions
==============================================================================*/

function sendEvent() {
  const eventName = data.type === actionTypes.ACTIVE_ON_SITE ? '__activity__' : data.event;
  const klaviyoEventData = getKlaviyoEventData(eventName);

  if (!hasUserIdentificationData(klaviyoEventData)) {
    log({
      Name: 'KlaviyoTag',
      Type: 'Message',
      EventName: 'Send Event',
      Message: '🛑 [ERROR] Request was not sent.',
      Reason:
        'Klaviyo User ID, Email, External ID, Anonymous ID or Klaviyo Exchange ID (_kx) must be present to identify the user'
    });
    if (!data.useOptimisticScenario) data.gtmOnFailure();
    return;
  }

  const url = 'https://a.klaviyo.com/api/events/';
  sendHttpRequest(
    url,
    (statusCode, headers, body) => {
      if (!data.useOptimisticScenario) {
        return statusCode >= 200 && statusCode < 300 ? data.gtmOnSuccess() : data.gtmOnFailure();
      }
    },
    {
      headers: buildRequestHeaders(),
      method: 'POST'
    },
    JSON.stringify(klaviyoEventData)
  );
}

function addToList() {
  const subscribeToEmail = !!(data.subscribeToMarketingEmails && isValidValue(data.email));
  const subscribeToSMS = !!(data.subscribeToMarketingSMS && isValidValue(data.phone));

  if (!subscribeToEmail && !subscribeToSMS) {
    log({
      Name: 'KlaviyoTag',
      Type: 'Message',
      EventName: 'Add to List',
      Message: '🛑 [ERROR] Request was not sent.',
      Reason:
        'At least one subscription channel must be selected and have its identifier: "Subscribe to marketing emails" with a non-empty Email, or "Subscribe to marketing SMS" with a non-empty Phone'
    });
    if (!data.useOptimisticScenario) data.gtmOnFailure();
    return;
  }

  const url = 'https://a.klaviyo.com/api/profile-subscription-bulk-create-jobs/';

  const addToListData = {
    data: {
      type: 'profile-subscription-bulk-create-job',
      attributes: {
        profiles: {
          data: [
            {
              type: 'profile',
              attributes: {}
            }
          ]
        }
      },
      relationships: {
        list: {
          data: {
            type: 'list',
            id: data.listId
          }
        }
      }
    }
  };

  const profileAttributes = addToListData.data.attributes.profiles.data[0].attributes;
  if (isValidValue(data.email)) profileAttributes.email = data.email;
  const subscriptions = {};
  if (subscribeToEmail) {
    subscriptions.email = {
      marketing: {
        consent: 'SUBSCRIBED'
      }
    };
  }
  if (subscribeToSMS) {
    subscriptions.sms = {
      marketing: {
        consent: 'SUBSCRIBED'
      }
    };
    profileAttributes.phone_number = data.phone;
  }
  profileAttributes.subscriptions = subscriptions;

  sendHttpRequest(
    url,
    (statusCode, headers, body) => {
      if (!data.useOptimisticScenario) {
        return statusCode >= 200 && statusCode < 300 ? data.gtmOnSuccess() : data.gtmOnFailure();
      }
    },
    {
      headers: buildRequestHeaders(),
      method: 'POST'
    },
    JSON.stringify(addToListData)
  );
}

function createOrUpdateProfile() {
  const url = 'https://a.klaviyo.com/api/profile-import/';

  const updateProfileData = {
    data: getProfileData()
  };

  sendHttpRequest(
    url,
    (statusCode, headers, body) => {
      if (!data.useOptimisticScenario) {
        return statusCode >= 200 && statusCode < 300 ? data.gtmOnSuccess() : data.gtmOnFailure();
      }
    },
    {
      headers: buildRequestHeaders(),
      method: 'POST'
    },
    JSON.stringify(updateProfileData)
  );
}

function getKlaviyoEventData(eventName) {
  return {
    data: {
      type: 'event',
      attributes: getAttributes(eventName)
    }
  };
}

function getAttributes(eventName) {
  const attributes = {
    properties: getProperties(eventName),
    metric: {
      data: {
        type: 'metric',
        attributes: {
          name: eventName
        }
      }
    },
    profile: {
      data: getProfileData()
    }
  };

  const uniqueId = data.uniqueId || eventData.unique_id;
  if (uniqueId) attributes.unique_id = uniqueId;

  const value = data.value || eventData.value;
  if (value) attributes.value = value;

  return attributes;
}

function getProfileData() {
  const profileData = {
    type: 'profile',
    attributes: getCustomerProperties()
  };
  if (data.klaviyoUserId) profileData.id = data.klaviyoUserId;

  return profileData;
}

function getProperties(eventName) {
  const eventPropertiesToIgnore = [
    'x-ga-protocol_version',
    'x-ga-measurement_id',
    'x-ga-gtm_version',
    'x-ga-page_id',
    'x-ga-system_properties',
    'client_id',
    'language',
    'x-ga-request_count',
    'ga_session_id',
    'ga_session_number',
    'x-ga-mp2-seg',
    'page_location',
    'page_referrer',
    'page_title',
    'ip_override',
    'user_agent',
    'x-ga-js_client_id',
    'screen_resolution',
    'x-ga-mp2-user_properties'
  ];
  const klaviyoProperties = {};

  if (data.forwardAllProperties) {
    let excludeKeys = [];
    if (data.excludeForwardingProperties)
      excludeKeys = data.excludeForwardingProperties.map((n) => n.name);

    for (let key in eventData) {
      const shouldIgnore = hasItem(eventPropertiesToIgnore, key);
      const shouldExclude = hasItem(excludeKeys, key);

      if (!shouldIgnore && !shouldExclude) {
        klaviyoProperties[key] = eventData[key];
      }
    }
  }

  if (eventData.page_location) {
    klaviyoProperties.page = eventData.page_location;
  }

  if (data.type === actionTypes.ACTIVE_ON_SITE) {
    klaviyoProperties['$is_session_activity'] = 'true';
    klaviyoProperties['$use_ip'] = 'true';
  }

  if (data.properties) {
    for (let key in data.properties) {
      klaviyoProperties[data.properties[key].name] = data.properties[key].value;
    }
  }

  if (eventName === 'Viewed Product') {
    let viewedItems = getViewedItems();

    if (viewedItems.length) {
      klaviyoProperties['$viewed_items'] = viewedItems;
    }
  }

  return klaviyoProperties;
}

function parseKx() {
  const urlSearchParams = (parseUrl(eventData.page_location) || {}).searchParams;
  const kxFromUrl = urlSearchParams && urlSearchParams['_kx'];
  if (kxFromUrl) return kxFromUrl;

  const kxFromStapeCookie = getCookieValues('stape_klaviyo_kx')[0];
  if (kxFromStapeCookie) return kxFromStapeCookie;

  const klaIdCookie = getCookieValues('__kla_id')[0];
  if (klaIdCookie) {
    const klaId = JSON.parse(fromBase64(klaIdCookie) || '{}');
    if (getType(klaId) === 'object' && klaId['$exchange_id']) {
      return klaId['$exchange_id'];
    }
  }
}

function getCustomerProperties() {
  const customerProperties = {
    properties: {}
  };

  if (data.email) customerProperties.email = data.email;
  else if (eventData.email) customerProperties.email = eventData.email;
  else if (data.storeEmail) {
    const emailCookie = getCookieValues('stape_klaviyo_email')[0];
    if (emailCookie) customerProperties.email = emailCookie;
  }

  const kx = parseKx();
  if (kx) customerProperties['_kx'] = kx;

  if (eventData.page_referrer)
    customerProperties.properties['$last_referrer'] = eventData.page_referrer;

  if (data.customerStandardProperties) {
    for (let key in data.customerStandardProperties) {
      customerProperties[data.customerStandardProperties[key].name] =
        data.customerStandardProperties[key].value;
    }
  }

  if (data.customerLocationProperties) {
    customerProperties.location = {};

    for (let key in data.customerLocationProperties) {
      customerProperties.location[data.customerLocationProperties[key].name] =
        data.customerLocationProperties[key].value;
    }
  }

  if (data.customerProperties) {
    for (let key in data.customerProperties) {
      customerProperties.properties[data.customerProperties[key].name] =
        data.customerProperties[key].value;
    }
  }

  if (customerProperties.email && data.storeEmail) {
    storeCookie('email', customerProperties.email);
  }

  if (customerProperties['_kx']) {
    storeCookie('kx', customerProperties['_kx']);
  }

  return customerProperties;
}

function storeCookie(name, value) {
  setCookie('stape_klaviyo_' + name, value, {
    domain: 'auto',
    path: '/',
    samesite: 'Lax',
    secure: true,
    'max-age': 63072000, // 2 years
    httpOnly: false
  });
}

function getViewedItems() {
  let viewedItems = [];
  const viewedItemsCookie = getCookieValues('stape_klaviyo_viewed_items')[0];

  if (viewedItemsCookie) {
    viewedItems = JSON.parse(viewedItemsCookie);
  }

  if (eventData.ItemId && eventData.Title) {
    viewedItems = updateViewedItems(viewedItems);
  }

  if (viewedItems.length) {
    viewedItems = viewedItems.slice(-5);

    storeCookie('viewed_items', JSON.stringify(viewedItems));
  }

  return viewedItems;
}

function updateViewedItems(viewedItems) {
  for (let key in viewedItems) {
    if (viewedItems[key].ItemId && makeString(viewedItems[key].ItemId) === eventData.ItemId) {
      viewedItems[key].Views = makeInteger(viewedItems[key].Views) + 1;

      return viewedItems;
    }
  }

  viewedItems.push({
    Title: eventData.Title,
    ItemId: eventData.ItemId,
    Categories: eventData.Categories || [eventData.category],
    ImageUrl: eventData.ImageUrl,
    Url: eventData.Url || eventData.page_location,
    Metadata: {
      Brand: eventData.Brand || eventData.brand,
      Price: eventData.Price || eventData.price,
      CompareAtPrice: eventData.CompareAtPrice
    },
    Views: 1,
    LastViewedDate: makeInteger(getTimestampMillis() / 1000)
  });

  return viewedItems;
}

function hasUserIdentificationData(klaviyoEventData) {
  const profileData = klaviyoEventData.data.attributes.profile.data;
  return (
    !!profileData.id ||
    !!profileData.attributes.email ||
    !!profileData.attributes._kx ||
    !!profileData.attributes.external_id ||
    !!profileData.attributes.anonymous_id
  );
}

function hasItem(arr, item) {
  for (let k in arr) {
    if (arr[k] === item) return true;
  }
  return false;
}

function buildRequestHeaders() {
  return {
    'X-Forwarded-For': eventData.ip_override
      ? eventData.ip_override.split(' ').join('').split(',')[0]
      : getRemoteAddress(),
    'Content-Type': 'application/vnd.api+json',
    Accept: 'application/vnd.api+json',
    Revision: API_VERSION,
    Authorization: 'Klaviyo-API-Key ' + data.apiKey
  };
}

/*==============================================================================
  Helpers
==============================================================================*/

function isConsentGivenOrNotRequired(data, eventData) {
  if (data.adStorageConsent !== 'required') return true;
  if (eventData.consent_state) return !!eventData.consent_state.ad_storage;
  const xGaGcs = eventData['x-ga-gcs'] || ''; // x-ga-gcs is a string like "G110"
  return xGaGcs[2] === '1';
}

function getUrl(eventData) {
  return eventData.page_location || getRequestHeader('referer') || eventData.page_referrer;
}

function shouldExitEarly(data, eventData) {
  if (!isConsentGivenOrNotRequired(data, eventData)) {
    data.gtmOnSuccess();
    return true;
  }

  const url = getUrl(eventData);
  if (url && url.lastIndexOf('https://gtm-msr.appspot.com/', 0) === 0) {
    data.gtmOnSuccess();
    return true;
  }

  return false;
}

function isValidValue(value) {
  const valueType = getType(value);
  if (valueType === 'null' || valueType === 'undefined' || value !== value) return false;
  return value !== '' && value !== 'undefined' && value !== 'null';
}

function log(rawDataToLog) {
  rawDataToLog.TraceId = getRequestHeader('trace-id');
  logToConsole(JSON.stringify(rawDataToLog));
}
