"use strict";

const REQUEST_HUB_MANAGED_URL = API_BASE_URL + '/managed/request';
const VALIDATE_HUB_MANAGED_REQUEST_URL = API_BASE_URL + '/managed/validate';

class HubManaged {

  constructor(form, feedbackData, submitData) {
    this._form = form;
    this._feedbackData = feedbackData;
    this._submitData = submitData;
  }

  validateEmail() {
    if (!$(this._form)[0].checkValidity()) {
      $(this._form).find(':input').addClass('show-invalid');
      this._feedbackData.errorMessage = 'Please fill in all required fields.';
      return;
    }

    this._feedbackData.inProgress = true;
    this._feedbackData.errorMessage = '';
    $.ajax({
      url: VALIDATE_HUB_MANAGED_REQUEST_URL,
      type: 'GET',
      data: {
        email: this._submitData.email
      }
    }).done(response => {
      if (response.isCompanyEmail && response.domainWithoutSuffix) {
        this._submitData.subdomain = response.domainWithoutSuffix;
      } else {
        this._submitData.subdomain = '';
      }
      this.onValidationSucceeded();
    }).fail(xhr => {
      this.onValidationFailed(xhr.status == 400 ? 'Please enter a valid email address.' : 'Validating email failed.');
    });
  }

  validateSubdomain() {
    if (!$(this._form)[0].checkValidity()) {
      $(this._form).find(':input').addClass('show-invalid');
      this._feedbackData.errorMessage = 'Please fill in all required fields.';
      return;
    }

    this._feedbackData.inProgress = true;
    this._feedbackData.errorMessage = '';
    $.ajax({
      url: VALIDATE_HUB_MANAGED_REQUEST_URL,
      type: 'GET',
      data: {
        subdomain: this._submitData.subdomain
      }
    }).done(_ => {
      this.onValidationSucceeded();
    }).fail(xhr => {
      this.onValidationFailed(xhr.status == 400 ? 'This subdomain is invalid or already taken.' : 'Validating subdomain failed.');
    });
  }

  validateQuantity() {
    if (!$(this._form)[0].checkValidity()) {
      $(this._form).find(':input').addClass('show-invalid');
      this._feedbackData.errorMessage = 'Please fill in all required fields.';
      return;
    }

    this._feedbackData.inProgress = true;
    this._feedbackData.errorMessage = '';
    $.ajax({
      url: VALIDATE_HUB_MANAGED_REQUEST_URL,
      type: 'GET',
      data: {
        quantity: this._submitData.quantity
      }
    }).done(_ => {
      this.onValidationSucceeded();
    }).fail(xhr => {
      this.onValidationFailed(xhr.status == 400 ? 'Please choose a valid number of seats.' : 'Validating quantity failed.');
    });
  }

  onValidationFailed(error) {
    this._feedbackData.inProgress = false;
    this._feedbackData.errorMessage = error;
  }

  onValidationSucceeded() {
    this._feedbackData.currentStep++;
    this._feedbackData.inProgress = false;
    this._feedbackData.errorMessage = '';
  }

  request() {
    if (!$(this._form)[0].checkValidity()) {
      $(this._form).find(':input').addClass('show-invalid');
      this._feedbackData.errorMessage = 'Please fill in all required fields.';
      return;
    }

    this._feedbackData.success = false;
    this._feedbackData.inProgress = true;
    this._feedbackData.errorMessage = '';
    $.ajax({
      url: REQUEST_HUB_MANAGED_URL,
      type: 'POST',
      data: this._submitData
    }).done(_ => {
      this.onRequestSucceeded();
    }).fail(xhr => {
      this.onRequestFailed(xhr.status == 400 ? 'Your request could not be processed. Please check your details and try again.' : 'Requesting Hub Managed failed.');
    });
  }

  onRequestFailed(error) {
    this._feedbackData.success = false;
    this._feedbackData.inProgress = false;
    this._feedbackData.errorMessage = error;
  }

  onRequestSucceeded() {
    this._feedbackData.success = true;
    this._feedbackData.inProgress = false;
    this._feedbackData.errorMessage = '';
    window.scrollTo(0, 0);
  }

}

function subdomainToURL(subdomain) {
  return `https://${subdomain}.${HUB_MANAGED_DOMAIN}`;
}
