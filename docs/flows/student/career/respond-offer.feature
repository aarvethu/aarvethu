@flow:STU-CAREER-OFFER @role:student @ui-verified
Feature: Respond to a career offer
  Background:
    Given I am signed in with the authorised student role and open Career requests

  Scenario: Eligible action
    When I accept or decline my valid offer
    Then the employer receives my decision and status updates

  Scenario: Refusal or retry
    When I choose an expired offer
    Then I see the expiry and no commitment

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
