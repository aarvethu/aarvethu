@flow:SUP-SPONSOR-APPROVE @role:support @ui-verified
Feature: Approve a sponsorship campaign
  As a support user I want to approve a campaign so that it can start showing as a sponsored placement.

  Background:
    Given I am signed in as a support user and I open the "Sponsor Campaigns" tab of the support console

  Scenario: Support user approves a campaign
    When I choose "Approve" on a campaign awaiting review
    Then I see "Saving…" while it saves
    And the campaign becomes approved

  Scenario: Approving fails
    Given the approval cannot be saved
    Then I see the reason in a message
    And the campaign stays awaiting review

  Scenario: Campaign is already decided
    Given the campaign is already approved or rejected
    Then "Approve" is not offered for it
