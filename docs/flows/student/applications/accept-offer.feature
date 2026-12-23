@flow:STU-APPS-ACCEPT-OFFER @role:student @ui-verified
Feature: Accept a college offer
  As a student I want to accept an offer and pay the admission fee so that my seat is confirmed.

  Background:
    Given I am signed in as a student and I open the "My Applications" page where an application has an offer

  Scenario: Student accepts the offer without KYC
    When I choose "Review Offer"
    Then I see the "Review Offer" dialog with "College:", "Course:", "Application:", "Admission fee:" and "Admission cancellation window:"
    And I see "KYC missing — upload next; required for admission."
    When I choose "Accept Offer & Continue"
    Then I see "KYC document needed" with "Government ID is required for admission."
    And I see "Go back", "Upload KYC document" and "Continue anyway"

  Scenario: Student continues anyway and pays
    When I choose "Continue anyway"
    Then the offer is accepted and the admission fee step opens
    And after paying the admission fee the application shows as confirmed

  Scenario: Student uploads KYC from the prompt
    When I choose "Upload KYC document"
    Then the KYC upload dialog opens
    And after the document is sent the offer acceptance can go ahead

  Scenario: Student declines for now
    When I choose "Not yet"
    Then the offer dialog closes and the offer stays open
