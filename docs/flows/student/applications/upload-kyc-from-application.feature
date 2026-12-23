@flow:STU-APPS-UPLOAD-KYC @role:student @ui-verified
Feature: Upload KYC from the application flow
  As a student I want to upload my identity document while accepting an offer so that I do not lose my place.

  Background:
    Given I am signed in as a student and I have an offer open in the "Review Offer" dialog

  Scenario: Student uploads KYC during offer acceptance
    When I choose "Accept Offer & Continue" and see "KYC document needed"
    And I choose "Upload KYC document"
    Then the KYC dialog opens with "Upload KYC document" and "KYC document type"
    When I pick my document type, choose a file and choose "Upload document"
    Then I see "KYC document uploaded."
    And the dialog closes and the offer acceptance can continue

  Scenario: Student uploads a wrong file
    When I choose a file that is not a PDF, JPG, PNG or WEBP
    Then I see "Use a PDF, JPG, PNG or WEBP file."
    And when the file is over 10MB I see "File must be 10MB or smaller."

  Scenario: Student has no file ready
    When I choose "Upload document" without choosing a file
    Then I see "Choose a document to upload."

  Scenario: Student uploads later
    When I close the prompt and later open "Profile → KYC Documents"
    Then my uploaded document is shown as "Pending verification"
