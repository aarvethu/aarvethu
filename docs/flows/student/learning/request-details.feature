@flow:STU-LEARN-ENQUIRY @role:student @ui-verified
Feature: Request course details
  Background:
    Given I am signed in with the authorised student role and open Learning Hub → Course details

  Scenario: Eligible action
    When I consent to an identified provider and submit my interest
    Then a persistent enquiry reference is visible to both authorised parties

  Scenario: Refusal or retry
    When service cannot save the enquiry
    Then no success or charge is shown

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
