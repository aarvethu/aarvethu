@flow:ADM-EXTERNAL-APPROVE @role:admin @ui-verified
Feature: Approve an external admission
  As a Super Admin I want to approve a college-submitted external admission claim so that the student's record is credited.

  Background:
    Given I am signed in as a Super Admin and I open the "External Admissions" tab of the Admin console

  Scenario: Admin checks and approves a claim
    Then I see the open external admission claims under "External Approvals"
    When I choose "View proof" on a claim
    Then I see the uploaded proof
    When I choose "Verify (Step 1)" and then "Approve"
    Then the claim is approved and removed from the open list

  Scenario: Admin adds a decision reason
    When I type in "Decision reason (optional)"
    Then the reason is saved with the decision

  Scenario: Nothing to verify
    Given a claim has no proof attached
    Then I see "Nothing to verify" and cannot approve it by mistake

  Scenario: The decision fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the claim stays open
