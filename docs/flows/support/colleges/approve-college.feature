@flow:SUP-COL-APPROVE @role:support @ui-verified
Feature: Approve a college
  As a support user I want to approve a submitted college so that it becomes a verified partner.

  Background:
    Given I am signed in as a support user and I open the "College Management" tab of the support console

  Scenario: Support user approves a submitted college
    When I choose "Approve" on a college that is awaiting review
    Then I confirm the approval
    And the college becomes a verified partner

  Scenario: College cannot be approved from this state
    Given the college is not awaiting review
    Then "Approve" is not offered for it

  Scenario: Approval fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the college stays in its previous state
