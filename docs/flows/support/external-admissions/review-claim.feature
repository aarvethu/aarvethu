@flow:SUP-EXTERNAL-REVIEW @role:support @ui-verified
Feature: Review an external admission
  As a support user I want to check a guide’s external admission claim so that the admission can be confirmed or denied.

  Background:
    Given I am signed in as a support user and I open the "External Admissions" tab of the support console

  Scenario: Support user reviews a claim
    When I choose "View proof" on a guide-submitted claim
    Then I see the submitted evidence
    When I choose "Verify (Step 1)" and then "Approve"
    Then the claim is accepted and the credits are released

  Scenario: Support user rejects a claim
    When I choose "Reject" and write a "Decision reason (optional)"
    Then the claim is rejected with the reason shown to the guide

  Scenario: Nothing to verify
    Then I see "Nothing to verify"
