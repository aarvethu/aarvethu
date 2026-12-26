@flow:STU-CAREER-APPLY @role:student @ui-verified
Feature: Apply to an employer
  Background:
    Given I am signed in with the authorised student role and open Career Hub → Opportunity

  Scenario: Eligible action
    When I preview my resume and consent to this employer then submit
    Then one career request appears with reference and status

  Scenario: Refusal or retry
    When I do not consent or opportunity is closed
    Then no applicant data is sent

  Scenario: Wrong account or role
    When I sign out or use an unauthorised account
    Then the system refuses the action without exposing records or changing their state
